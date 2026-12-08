import { randomInt } from "node:crypto";
import { Prisma } from "@prisma/client";
import { pageSize } from "./contracts";
import { db } from "./db";
import { DomainError } from "./errors";

export const occupied = Prisma.sql`
  (n."status" IN ('PAYMENT_PENDING', 'PAID', 'BLOCKED') OR
   (n."status" = 'RESERVED' AND r."status" = 'RESERVED' AND r."expiresAt" > CURRENT_TIMESTAMP))
`;

export async function openRaffle(slug: string) {
  const matches = await db.$queryRaw<{
    id: string; startNumber: number; endNumber: number; maxPerBuyer: number; totalNumbers: number;
  }[]>(Prisma.sql`
    SELECT f."id", f."startNumber", f."endNumber", f."maxPerBuyer", f."totalNumbers"
    FROM "Raffle" f JOIN "Organization" o ON o."id" = f."organizationId"
    WHERE f."slug" = ${slug} AND f."status" = 'ACTIVE' AND o."suspendedAt" IS NULL
      AND f."salesStartAt" <= CURRENT_TIMESTAMP AND f."salesEndAt" > CURRENT_TIMESTAMP
  `);
  if (!matches[0]) throw new DomainError(404, "RAFFLE_CLOSED", "Esta rifa no está aceptando apartados.");
  return matches[0];
}

export async function availabilitySummary(slug: string) {
  const raffle = await openRaffle(slug);
  const [counts] = await db.$queryRaw<{ sold: bigint; reserved: bigint; blocked: bigint }[]>(Prisma.sql`
    SELECT
      COUNT(*) FILTER (WHERE n."status" = 'PAID') AS sold,
      COUNT(*) FILTER (WHERE n."status" = 'PAYMENT_PENDING' OR
        (n."status" = 'RESERVED' AND r."status" = 'RESERVED' AND r."expiresAt" > CURRENT_TIMESTAMP)) AS reserved,
      COUNT(*) FILTER (WHERE n."status" = 'BLOCKED') AS blocked
    FROM "ReservedNumber" n
    LEFT JOIN "Reservation" r ON r."id" = n."reservationId"
    WHERE n."organizationId" = (SELECT "organizationId" FROM "Raffle" WHERE "id" = ${raffle.id}::uuid)
      AND n."raffleId" = ${raffle.id}::uuid
  `);
  const sold = Number(counts?.sold ?? 0n);
  const reserved = Number(counts?.reserved ?? 0n);
  const blocked = Number(counts?.blocked ?? 0n);
  const available = Math.max(0, raffle.totalNumbers - sold - reserved - blocked);
  return { total: raffle.totalNumbers, available, reserved, sold, blocked, occupiedPercent: Math.round((sold + reserved + blocked) / raffle.totalNumbers * 100) };
}

export async function recentRaffleActivity(slug: string) {
  const raffle = await openRaffle(slug);
  let rows;
  try {
    rows = await db.reservation.findMany({
      where: { raffleId: raffle.id, status: { in: ["RESERVED", "PAYMENT_PENDING", "PAID"] },
        OR: [{ status: "PAID" }, { expiresAt: { gt: new Date() } }] },
      orderBy: { createdAt: "desc" }, take: 8,
      select: { status: true, quantity: true, createdAt: true, customer: { select: { name: true, city: true } } },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2022") return [];
    throw error;
  }
  const now = Date.now();
  return rows.filter((row) => row.customer.city).map((row) => {
    const parts = row.customer.name.trim().split(/\s+/).filter(Boolean);
    const name = parts.length > 1 ? `${parts[0]} ${parts.at(-1)![0]}.` : `${parts[0]?.slice(0, 1) ?? "P"}.`;
    const minutes = Math.max(0, Math.floor((now - row.createdAt.getTime()) / 60_000));
    const ago = minutes < 1 ? "hace un momento" : minutes < 60 ? `hace ${minutes} min` :
      minutes < 1_440 ? `hace ${Math.floor(minutes / 60)} h` : `hace ${Math.floor(minutes / 1_440)} días`;
    return { name, city: row.customer.city, action: row.status === "PAID" ? "pagó" : "apartó", quantity: row.quantity, ago };
  });
}

export async function availability(slug: string, start?: number, single = false) {
  const raffle = await openRaffle(slug);
  const from = start ?? raffle.startNumber;
  if (from < raffle.startNumber || from > raffle.endNumber) {
    throw new DomainError(400, "OUT_OF_RANGE", "El número está fuera del rango de esta rifa.");
  }
  const to = Math.min(from + (single ? 0 : pageSize - 1), raffle.endNumber);
  const rows = await db.$queryRaw<{ number: number; status: string }[]>(Prisma.sql`
    SELECT n."number", n."status"::text
    FROM "ReservedNumber" n LEFT JOIN "Reservation" r ON r."id" = n."reservationId"
    WHERE n."raffleId" = ${raffle.id}::uuid AND n."number" BETWEEN ${from} AND ${to} AND ${occupied}
  `);
  const unavailable = new Map(rows.map(({ number, status }) => [
    number, status === "RESERVED" || status === "PAYMENT_PENDING" ? "apartado" : "ocupado",
  ] as const));
  return {
    from, to,
    numbers: Array.from({ length: to - from + 1 }, (_, offset) => {
      const number = from + offset;
      return { number, status: unavailable.get(number) ?? ("disponible" as const) };
    }),
  };
}

export async function randomAvailable(slug: string, quantity: number, excluded: number[] = []) {
  const raffle = await openRaffle(slug);
  if (quantity > raffle.maxPerBuyer) throw new DomainError(400, "PURCHASE_LIMIT", "La cantidad excede el máximo de esta rifa.");
  const excludedSet = new Set(excluded.filter((value) => value >= raffle.startNumber && value <= raffle.endNumber));
  const selected = new Set<number>();

  for (let attempt = 0; attempt < 3 && selected.size < quantity; attempt++) {
    const candidates = new Set<number>();
    for (let draw = 0; draw < quantity * 5; draw++) {
      const number = randomInt(raffle.startNumber, raffle.endNumber + 1);
      if (!selected.has(number) && !excludedSet.has(number)) candidates.add(number);
    }
    if (!candidates.size) break;
    const rows = await db.$queryRaw<{ number: number }[]>(Prisma.sql`
      SELECT n."number" FROM "ReservedNumber" n LEFT JOIN "Reservation" r ON r."id" = n."reservationId"
      WHERE n."raffleId" = ${raffle.id}::uuid AND n."number" IN (${Prisma.join([...candidates])}) AND ${occupied}
    `);
    const unavailable = new Set(rows.map((row) => row.number));
    for (const candidate of candidates) {
      if (!unavailable.has(candidate)) selected.add(candidate);
      if (selected.size === quantity) break;
    }
  }
  if (selected.size === quantity) return [...selected];

  // Scan allocations, not the full number space. Map a bounded range of ranks onto free gaps.
  const avoid = [...excludedSet, ...selected];
  const remaining = quantity - selected.size;
  const fraction = randomInt(0, 2 ** 40) / 2 ** 40;
  const rows = await db.$queryRaw<{ number: number }[]>(Prisma.sql`
    WITH endpoints AS (
      SELECT n."number" AS value
      FROM "ReservedNumber" n LEFT JOIN "Reservation" r ON r."id" = n."reservationId"
      WHERE n."raffleId" = ${raffle.id}::uuid AND ${occupied}
      UNION SELECT unnest(ARRAY[${Prisma.join(avoid.length ? avoid : [-1])}]::int[])
      UNION SELECT ${raffle.startNumber - 1}::int
      UNION SELECT ${raffle.endNumber + 1}::int
    ), edges AS (
      SELECT value, lead(value) OVER (ORDER BY value) - value - 1 AS width
      FROM endpoints WHERE value >= ${raffle.startNumber - 1}
    ), gaps AS (
      SELECT value, width, sum(width) OVER (ORDER BY value) AS cumulative
      FROM edges WHERE width > 0
    ), free AS (SELECT coalesce(max(cumulative), 0) AS total FROM gaps),
    ranks AS (
      SELECT ((floor(${fraction}::double precision * total)::bigint + offset_index) % NULLIF(total, 0)) AS rank
      FROM free, generate_series(0, ${remaining - 1}::int) AS offset_index
      WHERE offset_index < total
    )
    SELECT (value + 1 + rank - (cumulative - width))::int AS number
    FROM gaps JOIN ranks ON rank >= cumulative - width AND rank < cumulative
  `);
  for (const { number } of rows) selected.add(number);
  return [...selected];
}
