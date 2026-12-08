import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

export async function listOrganizerRaffles(organizationId: string) {
  const [raffles, paidByRaffle] = await Promise.all([
    db.raffle.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, slug: true, status: true, prize: true, drawAt: true, featured: true, createdAt: true, prizeCostCents: true,
        rule: { select: { result: { select: { observedAt: true } } } } },
    }),
    db.reservation.groupBy({
      by: ["raffleId"],
      where: { organizationId, status: "PAID", payment: { is: { status: "CONFIRMED" } } },
      _sum: { totalCents: true },
    }),
  ]);
  const revenueByRaffle = new Map(paidByRaffle.map(({ raffleId, _sum }) => [raffleId, _sum.totalCents ?? 0n]));
  return raffles.map((raffle) => {
    const confirmedRevenueCents = revenueByRaffle.get(raffle.id) ?? 0n;
    return {
      ...raffle,
      drawAt: raffle.status === "COMPLETED" ? raffle.rule?.result?.observedAt ?? raffle.drawAt : raffle.drawAt,
      confirmedRevenueCents,
      estimatedProfitCents: raffle.prizeCostCents === null ? null : confirmedRevenueCents - BigInt(raffle.prizeCostCents),
    };
  });
}

export function findOrganizerRaffle(organizationId: string, raffleId: string) {
  return db.raffle.findFirst({
    where: { id: raffleId, organizationId },
    select: { id: true, organizationId: true, name: true, status: true },
  });
}

export async function listOrganizerResults(organizationId: string) {
  try {
    return await db.raffle.findMany({
      where: { organizationId, rule: { is: { result: { isNot: null } } } },
      orderBy: { drawAt: "desc" },
      select: {
        id: true, name: true, slug: true, prize: true, numberWidth: true,
        rule: { select: { result: { select: { winningNumber: true, winnerMask: true, winnerPhotoUrl: true, winnerTestimonial: true, winnerConsentAt: true, winnerPublicationUrl: true, evidenceUrl: true } } } },
      },
    });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2022") throw error;
    const raffles = await db.raffle.findMany({
      where: { organizationId, rule: { is: { result: { isNot: null } } } },
      orderBy: { drawAt: "desc" },
      select: {
        id: true, name: true, slug: true, prize: true, numberWidth: true,
        rule: { select: { result: { select: { winningNumber: true, winnerMask: true, winnerPhotoUrl: true, winnerTestimonial: true, winnerConsentAt: true, evidenceUrl: true } } } },
      },
    });
    return raffles.map((raffle) => ({
      ...raffle,
      rule: raffle.rule ? { ...raffle.rule, result: raffle.rule.result ? { ...raffle.rule.result, winnerPublicationUrl: null } : null } : null,
    }));
  }
}

export function listPendingReservations(organizationId: string) {
  return db.reservation.findMany({
    where: {
      organizationId,
      status: { in: ["RESERVED", "PAYMENT_PENDING"] },
      expiresAt: { gt: new Date() },
      payment: { is: null },
    },
    orderBy: { createdAt: "asc" },
    take: 100,
    select: {
      id: true,
      folio: true,
      createdAt: true,
      expiresAt: true,
      quantity: true,
      totalCents: true,
      paymentLabel: true,
      buyerNote: true,
      customer: { select: { name: true, phone: true } },
      raffle: { select: { name: true, numberWidth: true } },
      numbers: { orderBy: { number: "asc" }, select: { number: true, status: true } },
    },
  });
}

export async function listOrganizerActivity(organizationId: string, take = 12, raffleId?: string, action?: string) {
  const entries = await db.auditLog.findMany({
    where: {
      organizationId,
      ...(raffleId ? { action: "winner.story.updated", resourceId: raffleId } : {}),
      ...(action && !raffleId ? { action } : {}),
    },
    orderBy: { createdAt: "desc" }, take: Math.min(Math.max(take, 1), 100),
    select: { id: true, actor: true, action: true, resource: true, resourceId: true, next: true, createdAt: true },
  });
  const actorIds = [...new Set(entries.map(({ actor }) => actor).filter((id) => /^[0-9a-f-]{36}$/i.test(id)))];
  const users = actorIds.length ? await db.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, email: true } }) : [];
  const emails = new Map(users.map(({ id, email }) => [id, email]));
  return entries.map((entry) => ({ ...entry, actorEmail: emails.get(entry.actor) ?? "Sistema" }));
}
