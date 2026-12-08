import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { idempotencyContract, reserveContract } from "./contracts";
import { activeKey, hash, privateHash, publicFolio, reservationToken } from "./crypto";
import { db } from "./db";
import { DomainError } from "./errors";
import { validatePackagePurchase } from "./ticket-packages";

type Trace = { requestId: string; ipHash: string | null; userAgent: string | null };

const reservationSelect = {
  id: true, folio: true, accessKeyId: true, status: true, createdAt: true, expiresAt: true,
  requestHash: true, totalCents: true, unitPriceCents: true, quantity: true, buyerNote: true,
  paymentLabel: true, paymentInstructions: true,
  customer: { select: { name: true, phone: true } },
  numbers: { orderBy: { number: "asc" }, select: { number: true } },
  raffle: {
    select: {
      name: true, prize: true, description: true, slug: true, numberWidth: true, drawAt: true,
      organization: { select: { name: true, demo: true } },
      rule: { select: { sourceLabel: true, method: true, digits: true, fallback: true } },
    },
  },
} satisfies Prisma.ReservationSelect;

type StoredReservation = Prisma.ReservationGetPayload<{ select: typeof reservationSelect }>;

function buyerPaymentInstructions(instructions: string) {
  return instructions.split(/\r?\n/).filter((line) => {
    const hidesRafflePurpose = /no\s+(?:escribas?|menciones?|uses?|pongas?)[^\n]{0,100}\brifa\b/i.test(line)
      || (/concepto/i.test(line) && /\brifa\b/i.test(line) && /nombre completo/i.test(line));
    return !hidesRafflePurpose;
  }).join("\n").trim();
}

function toReceipt(row: StoredReservation, now: Date) {
  const expired = row.status === "RESERVED" && row.expiresAt <= now;
  return {
    folio: row.folio,
    status: expired ? ("EXPIRED" as const) : row.status,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    totalCents: row.totalCents.toString(),
    unitPriceCents: row.unitPriceCents,
    quantity: row.quantity,
    paidQuantity: Number(row.totalCents / BigInt(row.unitPriceCents)),
    numbers: row.numbers.map(({ number }) => number),
    paymentLabel: row.paymentLabel,
    buyerNote: row.buyerNote,
    instructions: row.status === "RESERVED" && !expired ? buyerPaymentInstructions(row.paymentInstructions) : null,
    raffle: {
      name: row.raffle.name, prize: row.raffle.prize, description: row.raffle.description,
      slug: row.raffle.slug, numberWidth: row.raffle.numberWidth, drawAt: row.raffle.drawAt.toISOString(),
      organizationName: row.raffle.organization.name, demo: row.raffle.organization.demo,
      rule: row.raffle.rule,
    },
  };
}

async function databaseNow(tx: Prisma.TransactionClient) {
  const [row] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`;
  return row.now;
}

async function expireLocked(
  tx: Prisma.TransactionClient,
  raffle: { id: string; organizationId: string },
  where: Prisma.ReservationWhereInput,
  now: Date,
  trace: Trace,
  take?: number,
) {
  const expired = await tx.reservation.findMany({
    where: {
      ...where, raffleId: raffle.id, organizationId: raffle.organizationId, status: "RESERVED",
      expiresAt: { lte: now },
    },
    orderBy: { expiresAt: "asc" },
    take,
    select: { id: true },
  });
  if (!expired.length) return 0;
  const ids = expired.map(({ id }) => id);
  await tx.reservedNumber.updateMany({
    where: { organizationId: raffle.organizationId, raffleId: raffle.id, reservationId: { in: ids }, status: "RESERVED" },
    data: { status: "EXPIRED" },
  });
  await tx.reservation.updateMany({
    where: { organizationId: raffle.organizationId, raffleId: raffle.id, id: { in: ids }, status: "RESERVED" },
    data: { status: "EXPIRED" },
  });
  await tx.auditLog.createMany({
    data: expired.map(({ id }) => ({
      organizationId: raffle.organizationId, actor: "system", action: "reservation.expired",
      resource: "reservation", resourceId: id, previous: { status: "RESERVED" },
      next: { status: "EXPIRED" }, reason: "reservation_timeout", ...trace,
    })),
  });
  return expired.length;
}

export async function reserve(slug: string, payload: unknown, key: unknown, trace: Trace) {
  const input = reserveContract.parse(payload);
  const idempotencyKey = idempotencyContract.parse(key);
  const requestHash = privateHash("reservation-intent:" + JSON.stringify(input));

  try {
    return await db.$transaction(async (tx) => {
      const [raffle] = await tx.$queryRaw<{
        id: string; organizationId: string; status: string; startNumber: number; endNumber: number;
        maxPerBuyer: number; priceCents: number; reserveMinutes: number; salesStartAt: Date; salesEndAt: Date;
      }[]>`
        SELECT r."id", r."organizationId", r."status", r."startNumber", r."endNumber",
          r."maxPerBuyer", r."priceCents", r."reserveMinutes", r."salesStartAt", r."salesEndAt"
        FROM "Raffle" r JOIN "Organization" o ON o."id" = r."organizationId"
        WHERE r."slug" = ${slug} AND r."status" <> 'DRAFT' AND o."suspendedAt" IS NULL FOR UPDATE OF r
      `;
      if (!raffle) throw new DomainError(404, "RAFFLE_NOT_FOUND", "No encontramos esa rifa.");
      const now = await databaseNow(tx);
      const phaseColumns = await tx.$queryRaw<{ column_name: string }[]>`
        SELECT column_name FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name IN ('Customer', 'Reservation')
          AND column_name IN ('city', 'paidQuantity')
      `;
      const canSaveCity = phaseColumns.some(({ column_name }) => column_name === "city");
      const canSavePaidQuantity = phaseColumns.some(({ column_name }) => column_name === "paidQuantity");
      const existing = await tx.reservation.findUnique({
        where: { raffleId_idempotencyKey: { raffleId: raffle.id, idempotencyKey } }, select: reservationSelect,
      });
      if (existing) {
        if (existing.requestHash !== requestHash) throw new DomainError(409, "REQUEST_CHANGED", "La solicitud anterior tiene datos diferentes.");
        return { ...toReceipt(existing, now), accessToken: reservationToken(existing.id, existing.accessKeyId) };
      }
      if (raffle.status !== "ACTIVE" || raffle.salesStartAt > now || raffle.salesEndAt <= now) {
        throw new DomainError(409, "RAFFLE_CLOSED", "Esta rifa ya no está aceptando apartados.");
      }
      if (input.numbers.some((number) => number < raffle.startNumber || number > raffle.endNumber)) {
        throw new DomainError(400, "OUT_OF_RANGE", "Hay números fuera del rango de la rifa.");
      }
      if (input.numbers.length > raffle.maxPerBuyer) {
        throw new DomainError(400, "PURCHASE_LIMIT", "La cantidad excede el máximo de esta rifa.");
      }
      const method = await tx.paymentMethod.findFirst({
        where: { id: input.methodId, active: true, type: "TRANSFER", organizationId: raffle.organizationId },
        select: { id: true, label: true, instructions: true },
      });
      if (!method) throw new DomainError(400, "PAYMENT_METHOD", "Elige un método de pago disponible.");

      const customer = await tx.customer.upsert({
        where: { organizationId_phone: { organizationId: raffle.organizationId, phone: input.phone } },
        create: { organizationId: raffle.organizationId, phone: input.phone, name: input.name, email: input.email || null, ...(canSaveCity ? { city: input.city || null } : {}) },
        update: input.city && canSaveCity ? { city: input.city } : {},
        select: { id: true },
      });
      await expireLocked(tx, raffle, {
        OR: [{ customerId: customer.id }, { numbers: { some: { number: { in: input.numbers } } } }],
      }, now, trace);

      const [owned, conflict] = await Promise.all([
        tx.reservation.aggregate({
          where: {
            raffleId: raffle.id, organizationId: raffle.organizationId, customerId: customer.id,
            status: { in: ["RESERVED", "PAYMENT_PENDING", "PAID"] },
          },
          _sum: { quantity: true },
        }),
        tx.reservedNumber.findFirst({
          where: {
            raffleId: raffle.id, organizationId: raffle.organizationId, number: { in: input.numbers },
            status: { in: ["RESERVED", "PAYMENT_PENDING", "PAID", "BLOCKED"] },
          },
          select: { number: true },
        }),
      ]);
      if ((owned._sum.quantity ?? 0) + input.numbers.length > raffle.maxPerBuyer) {
        throw new DomainError(409, "BUYER_LIMIT", "Alcanzaste el máximo de boletos para esta rifa.");
      }
      if (conflict) throw new DomainError(409, "NUMBER_OCCUPIED", "Un número acaba de ser apartado. Selecciona otro.");

      const id = randomUUID();
      const accessKeyId = activeKey("ACCESS");
      const accessToken = reservationToken(id, accessKeyId);
      const quantity = input.numbers.length;
      const paidQuantity = input.paidQuantity ?? quantity;
      if (paidQuantity < quantity && !canSavePaidQuantity) {
        throw new DomainError(503, "PACKAGE_MIGRATION_REQUIRED", "Este paquete de regalo estará disponible cuando el portal termine de actualizarse.");
      }
      const packageError = validatePackagePurchase({ assignedQuantity: quantity, paidQuantity, previousQuantity: owned._sum.quantity ?? 0, maxPerBuyer: raffle.maxPerBuyer });
      if (packageError) throw new DomainError(400, "PACKAGE_INVALID", packageError);
      const expiresAt = new Date(Math.min(raffle.salesEndAt.getTime(), now.getTime() + raffle.reserveMinutes * 60_000));
      const row = await tx.reservation.create({
        data: {
          id, organizationId: raffle.organizationId, raffleId: raffle.id, customerId: customer.id,
          paymentMethodId: method.id, paymentLabel: method.label, paymentInstructions: method.instructions,
          buyerNote: input.note || null,
          folio: publicFolio("RF"), accessHash: hash(accessToken), accessKeyId, idempotencyKey, requestHash,
          unitPriceCents: raffle.priceCents, quantity, ...(canSavePaidQuantity ? { paidQuantity } : {}), totalCents: BigInt(raffle.priceCents) * BigInt(paidQuantity),
          expiresAt, createdAt: now,
          numbers: { create: input.numbers.map((number) => ({ number, status: "RESERVED" })) },
        },
        select: reservationSelect,
      });
      await tx.auditLog.create({
        data: {
          organizationId: raffle.organizationId, actor: "public_buyer", action: "reservation.created",
          resource: "reservation", resourceId: id, next: { status: "RESERVED", quantity },
          ...trace,
        },
      });
      return { ...toReceipt(row, now), accessToken };
    }, { maxWait: 8_000, timeout: 12_000 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new DomainError(409, "NUMBER_OCCUPIED", "Un número acaba de ser apartado. Selecciona otro.");
    }
    throw error;
  }
}

export async function getReceipt(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const row = await db.reservation.findFirst({
    where: {
      accessHash: hash(token),
      OR: [{ status: "PAID" }, { expiresAt: { gt: new Date(Date.now() - 24 * 60 * 60_000) } }],
      raffle: { status: { not: "DRAFT" }, organization: { suspendedAt: null } },
    },
    select: reservationSelect,
  });
  return row ? { ...toReceipt(row, new Date()), buyer: row.customer } : null;
}

export async function expireBatch() {
  const candidates = await db.reservation.findMany({
    where: { status: "RESERVED", expiresAt: { lte: new Date() } },
    orderBy: { expiresAt: "asc" },
    take: 200,
    select: { raffleId: true, organizationId: true },
  });
  const raffles = new Map(candidates.map((row) => [row.raffleId, row.organizationId]));
  let expired = 0;
  for (const [id, organizationId] of raffles) {
    expired += await db.$transaction(async (tx) => {
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Raffle" WHERE "id" = ${id}::uuid FOR UPDATE SKIP LOCKED
      `;
      if (!locked) return 0;
      return expireLocked(tx, { id, organizationId }, {}, await databaseNow(tx), {
        requestId: randomUUID(), ipHash: null, userAgent: null,
      }, 200);
    });
  }
  return expired;
}
