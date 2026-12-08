import "./setup.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { availability, randomAvailable } from "../src/lib/availability";
import { reserveContract } from "../src/lib/contracts";
import { activeKey, hash, publicFolio, reservationToken, signTicket, ticketQrToken } from "../src/lib/crypto";
import { db } from "../src/lib/db";
import { DomainError } from "../src/lib/errors";
import { rateLimit } from "../src/lib/http";
import { expireBatch, getReceipt, reserve } from "../src/lib/reservations";
import { verifyReference } from "../src/lib/verification";
import { authenticateOrganizer, createOrganizerSession, hashPassword, resolveOrganizerSession } from "../src/lib/organizer-auth";
import { findOrganizerRaffle, listOrganizerRaffles, listOrganizerResults } from "../src/lib/organizer-data";

after(() => db.$disconnect());

const trace = () => ({ requestId: randomUUID(), ipHash: null, userAgent: "phase-one-tests" });

test("la sesión resuelve rol y tenant desde membresía activa en el servidor", async () => {
  const owned = await fixture();
  const other = await fixture();
  const email = `${randomUUID()}@example.test`;
  const password = "correct-horse-battery-staple";
  const user = await db.user.create({ data: { email, passwordHash: await hashPassword(password) } });
  await db.organizationMember.create({
    data: { organizationId: owned.organization.id, userId: user.id, role: "OPERATOR", status: "ACTIVE" },
  });
  const token = await createOrganizerSession(user.id);

  assert.equal(await authenticateOrganizer(email, "incorrect-password"), null);
  assert.equal(await authenticateOrganizer(email, password), user.id);
  assert.deepEqual(await resolveOrganizerSession(token), {
    userId: user.id, organizationId: owned.organization.id, organizationName: owned.organization.name, role: "OPERATOR",
  });
  assert.equal(await resolveOrganizerSession(undefined), null);

  const ownRaffles = await listOrganizerRaffles(owned.organization.id);
  assert.ok(ownRaffles.some((raffle) => raffle.id === owned.raffle.id));
  assert.ok(!ownRaffles.some((raffle) => raffle.id === other.raffle.id));
  assert.equal(await findOrganizerRaffle(owned.organization.id, other.raffle.id), null);
  assert.equal((await findOrganizerRaffle(owned.organization.id, owned.raffle.id))?.organizationId, owned.organization.id);
  await completeFixture(owned);
  await completeFixture(other);
  const ownResults = await listOrganizerResults(owned.organization.id);
  assert.ok(ownResults.some((raffle) => raffle.id === owned.raffle.id));
  assert.ok(!ownResults.some((raffle) => raffle.id === other.raffle.id));

  await db.organizationMember.update({
    where: { organizationId_userId: { organizationId: owned.organization.id, userId: user.id } },
    data: { status: "SUSPENDED" },
  });
  assert.equal(await authenticateOrganizer(email, password), null);
  assert.equal(await resolveOrganizerSession(token), null);
});

async function fixture(total = 50, maxPerBuyer = 4) {
  const slug = "test-" + randomUUID();
  const organization = await db.organization.create({
    data: { name: "Pruebas aisladas", slug, demo: true },
  });
  const raffle = await db.raffle.create({
    data: {
      organizationId: organization.id, slug, name: "Rifa de prueba", prize: "Premio de prueba",
      description: "Fixture aislado", image: "/imagenes/consola.webp", category: "Pruebas",
      status: "ACTIVE", startNumber: 0, endNumber: total - 1, totalNumbers: total,
      numberWidth: String(total - 1).length, priceCents: 1990, maxPerBuyer, reserveMinutes: 15,
      salesStartAt: new Date(Date.now() - 86_400_000), salesEndAt: new Date(Date.now() + 3_600_000),
      drawAt: new Date(Date.now() + 7_200_000),
    },
  });
  const method = await db.paymentMethod.create({
    data: {
      organizationId: organization.id, label: "Transferencia de prueba", type: "TRANSFER",
      instructions: "Instrucciones de prueba",
    },
  });
  const intent = (numbers: number[], phone = "5512345678") => ({
    numbers, name: "Compradora Demo", phone, methodId: method.id,
  });
  return { organization, raffle, method, intent };
}

async function completeFixture(data: Awaited<ReturnType<typeof fixture>>) {
  const now = new Date();
  await db.raffle.update({ where: { id: data.raffle.id }, data: { status: "COMPLETED" } });
  await db.drawRule.create({
    data: {
      organizationId: data.organization.id,
      raffleId: data.raffle.id,
      sourceLabel: "Fuente de prueba",
      method: "Número de prueba",
      digits: data.raffle.numberWidth,
      fallback: "Sin alternativa",
      lockedAt: now,
      ruleHash: "a".repeat(64),
      result: {
        create: {
          rawValue: "01",
          winningNumber: 1,
          observedAt: now,
          publishedAt: now,
          deliveryStatus: "Pendiente",
        },
      },
    },
  });
}

test("el contrato deriva cantidad de una lista única y conserva campos autorizados", async () => {
  const { intent } = await fixture();
  assert.equal(reserveContract.safeParse(intent([5, 5])).success, false);
  assert.deepEqual(reserveContract.parse(intent([6, 2])).numbers, [2, 6]);
  const fields = Object.keys(reserveContract.shape).sort();
  assert.deepEqual(fields, ["city", "email", "methodId", "name", "note", "numbers", "paidQuantity", "phone"]);
});

test("reserva idempotente calcula precio desde la rifa y verifica un apartado pendiente", async () => {
  const { raffle, intent } = await fixture();
  const key = randomUUID();
  const [first, second] = await Promise.all([
    reserve(raffle.slug, intent([4, 2]), key, trace()),
    reserve(raffle.slug, intent([2, 4]), key, trace()),
  ]);
  assert.equal(first.totalCents, "3980");
  assert.equal(first.status, "RESERVED");
  assert.equal(first.accessToken, second.accessToken);
  assert.equal(first.folio, second.folio);
  assert.deepEqual((await getReceipt(first.accessToken))?.numbers, [2, 4]);
  assert.equal((await verifyReference(first.folio)).status, "PAYMENT_PENDING");
  assert.equal(await db.reservation.count({ where: { raffleId: raffle.id } }), 1);
  assert.equal(await db.payment.count({ where: { reservation: { raffleId: raffle.id } } }), 0);
  await assert.rejects(reserve(raffle.slug, intent([7]), key, trace()), { code: "REQUEST_CHANGED" });
});

test("concurrencia sobre un número permite exactamente una reserva", async () => {
  const { raffle, intent } = await fixture();
  const results = await Promise.allSettled([
    reserve(raffle.slug, intent([10], "5512345678"), randomUUID(), trace()),
    reserve(raffle.slug, intent([10], "5512345679"), randomUUID(), trace()),
  ]);
  assert.equal(results.filter(({ status }) => status === "fulfilled").length, 1);
  const denied = results.find((result) => result.status === "rejected");
  assert.ok(denied?.reason instanceof DomainError);
  assert.equal(denied.reason.code, "NUMBER_OCCUPIED");
  assert.equal(await db.reservedNumber.count({ where: { raffleId: raffle.id, number: 10, status: "RESERVED" } }), 1);
});

test("límites de rango, compra y cupo agregado se aplican antes de reservar", async () => {
  const { raffle, intent } = await fixture(50, 2);
  await assert.rejects(reserve(raffle.slug, intent([50]), randomUUID(), trace()), { code: "OUT_OF_RANGE" });
  await assert.rejects(reserve(raffle.slug, intent([1, 2, 3]), randomUUID(), trace()), { code: "PURCHASE_LIMIT" });
  const settled = await Promise.allSettled([
    reserve(raffle.slug, intent([1, 2]), randomUUID(), trace()),
    reserve(raffle.slug, intent([3, 4]), randomUUID(), trace()),
  ]);
  assert.equal(settled.filter(({ status }) => status === "fulfilled").length, 1);
  assert.equal(settled.find((result) => result.status === "rejected")?.reason.code, "BUYER_LIMIT");
});

test("un medio de otro tenant queda fuera de la reserva y las FK impiden cruces", async () => {
  const a = await fixture();
  const b = await fixture();
  await assert.rejects(
    reserve(a.raffle.slug, { ...a.intent([1]), methodId: b.method.id }, randomUUID(), trace()),
    { code: "PAYMENT_METHOD" },
  );
  await assert.rejects(db.reservedNumber.create({
    data: { organizationId: b.organization.id, raffleId: a.raffle.id, number: 1, status: "BLOCKED" },
  }), { code: "P2003" });
});

async function expiredFixture(f: Awaited<ReturnType<typeof fixture>>, number: number) {
  const id = randomUUID();
  const accessKeyId = activeKey("ACCESS");
  const customer = await db.customer.create({
    data: { organizationId: f.organization.id, name: "Comprador demo", phone: "+525533221100" },
  });
  return db.reservation.create({
    data: {
      id, organizationId: f.organization.id, raffleId: f.raffle.id, customerId: customer.id,
      paymentMethodId: f.method.id, paymentLabel: f.method.label, paymentInstructions: f.method.instructions,
      folio: publicFolio("RF"), idempotencyKey: randomUUID(), requestHash: hash("test"), accessKeyId,
      accessHash: hash(reservationToken(id, accessKeyId)),
      unitPriceCents: f.raffle.priceCents, quantity: 1, totalCents: BigInt(f.raffle.priceCents),
      createdAt: new Date(Date.now() - 30 * 60_000), expiresAt: new Date(Date.now() - 15 * 60_000),
      numbers: { create: { number, status: "RESERVED" } },
    },
  });
}

test("el worker libera vencidos y la auditoría es append-only", async () => {
  const f = await fixture();
  const reservation = await expiredFixture(f, 10);
  assert.equal((await availability(f.raffle.slug, 10, true)).numbers[0].status, "disponible");
  assert.ok(await expireBatch() >= 1);
  const expired = await db.reservation.findUniqueOrThrow({ where: { id: reservation.id } });
  assert.equal(expired.status, "EXPIRED");
  const audit = await db.auditLog.findFirstOrThrow({
    where: { resourceId: reservation.id, action: "reservation.expired" },
  });
  await assert.rejects(db.auditLog.update({ where: { id: audit.id }, data: { actor: "modificado" } }));
  assert.equal((await verifyReference(reservation.folio)).status, "CANCELLED");
});

test("puede reutilizar un número vencido antes de que corra el worker", async () => {
  const f = await fixture();
  await expiredFixture(f, 10);
  await reserve(f.raffle.slug, f.intent([10]), randomUUID(), trace());
  assert.equal((await availability(f.raffle.slug, 10, true)).numbers[0].status, "apartado");
});

test("mil millones de plazas mantienen páginas acotadas y asignaciones sparse", async () => {
  const { raffle } = await fixture(1_000_000_000);
  assert.equal(await db.reservedNumber.count({ where: { raffleId: raffle.id } }), 0);
  assert.equal((await availability(raffle.slug, 58392017)).numbers.length, 60);
  assert.equal((await availability(raffle.slug, 999999999)).numbers.length, 1);
  const suggested = await randomAvailable(raffle.slug, 4);
  assert.equal(new Set(suggested).size, 4);
  assert.ok(suggested.every((n) => n >= 0 && n < 1_000_000_000));
  assert.equal(await db.reservedNumber.count({ where: { raffleId: raffle.id } }), 0);
});

test("las sugerencias densas devuelven solo plazas libres y respetan exclusiones", async () => {
  const { raffle, organization } = await fixture();
  await db.reservedNumber.createMany({
    data: [...Array(48).keys()].map((number) => ({
      organizationId: organization.id, raffleId: raffle.id, number, status: "BLOCKED",
    })),
  });
  assert.deepEqual((await randomAvailable(raffle.slug, 4)).sort(), [48, 49]);
  assert.deepEqual(await randomAvailable(raffle.slug, 4, [49]), [48]);
});

test("el QR y el folio consultan vigencia actual y la firma cubre el número", async () => {
  const { raffle, organization, intent } = await fixture();
  const receipt = await reserve(raffle.slug, intent([7]), randomUUID(), trace());
  const reservation = await db.reservation.findUniqueOrThrow({
    where: { folio: receipt.folio }, include: { numbers: true },
  });
  const allocation = reservation.numbers[0];
  const paymentId = randomUUID();
  const issuedAt = new Date();
  const fields = { id: randomUUID(), raffleId: raffle.id, number: 7, paymentId, issuedAt, version: 1 };
  const keyId = activeKey("TICKET");
  const qr = ticketQrToken(fields.id, keyId);
  const folio = publicFolio("SC");
  await db.$transaction([
    db.reservation.update({ where: { id: reservation.id }, data: { status: "PAID" } }),
    db.reservedNumber.update({ where: { id: allocation.id }, data: { status: "PAID" } }),
    db.payment.create({
      data: {
        id: paymentId, organizationId: organization.id, reservationId: reservation.id,
        amountCents: reservation.totalCents, confirmedAt: issuedAt, status: "CONFIRMED",
      },
    }),
    db.digitalTicket.create({
      data: {
        ...fields, organizationId: organization.id, allocationId: allocation.id, folio, keyId,
        signature: signTicket(fields, keyId), tokens: { create: { tokenHash: hash(qr) } },
      },
    }),
  ]);
  assert.equal((await verifyReference(folio)).status, "VALID");
  assert.equal((await verifyReference("https://demo.example/verificar?folio=" + qr)).status, "VALID");
  assert.equal((await verifyReference(publicFolio("SC"))).status, "NOT_FOUND");
  await db.digitalTicket.update({ where: { folio }, data: { status: "REVOKED" } });
  assert.equal((await verifyReference(qr)).status, "REVOKED");
  assert.equal((await verifyReference(folio)).status, "REVOKED");
  await db.digitalTicket.update({ where: { folio }, data: { number: 8 } });
  assert.equal((await verifyReference(folio)).status, "INVALID");
});

test("la cuota de verificación se actualiza atómicamente", async () => {
  const identity = randomUUID();
  const results = await Promise.allSettled(Array.from({ length: 6 }, () => rateLimit("test-verifier", identity, 3)));
  assert.equal(results.filter(({ status }) => status === "fulfilled").length, 3);
  assert.equal(results.filter((result) => result.status === "rejected" && result.reason.status === 429).length, 3);
});
