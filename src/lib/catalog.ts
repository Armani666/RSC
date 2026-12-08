import { NumberStatus, Prisma, RaffleStatus } from "@prisma/client";
import { db } from "./db";

export type PublicStatus = "todas" | "activa" | "proxima" | "finalizada" | "pausada";

type TimedRaffle = { status: RaffleStatus; salesStartAt: Date; salesEndAt: Date };

export function publicStatus(raffle: TimedRaffle, now = new Date()): PublicStatus {
  if (raffle.status === "ENDED" || raffle.status === "COMPLETED" || raffle.salesEndAt <= now) return "finalizada";
  if (raffle.status === "PAUSED") return "pausada";
  if (raffle.status === "SCHEDULED" || raffle.salesStartAt > now) return "proxima";
  return "activa";
}

const orgSelect = { slug: true, name: true, identityVerifiedAt: true, demo: true } as const;
const published = {
  status: { not: "DRAFT" },
  organization: { suspendedAt: null },
} satisfies Prisma.RaffleWhereInput;

const cardSelect = {
  id: true, slug: true, name: true, description: true, prize: true, image: true, gallery: true, liveUrl: true,
  category: true, featured: true, directSaleEnabled: true, directSalePriceCents: true, status: true, startNumber: true, endNumber: true,
  totalNumbers: true, numberWidth: true, priceCents: true, maxPerBuyer: true, reserveMinutes: true,
  salesStartAt: true, salesEndAt: true, drawAt: true,
  organization: { select: orgSelect },
  rule: { select: { result: { select: { observedAt: true } } } },
  _count: { select: { numbers: { where: { status: NumberStatus.PAID } } } },
} satisfies Prisma.RaffleSelect;

export type RaffleCard = Prisma.RaffleGetPayload<{ select: typeof cardSelect }>;

const resultSelectLegacy = {
  sourceLabel: true, method: true, digits: true, fallback: true, lockedAt: true, ruleHash: true,
  result: {
    select: {
      rawValue: true, winningNumber: true, winnerMask: true, observedAt: true, publishedAt: true,
      checkedAt: true, evidenceUrl: true, deliveryStatus: true, deliveredAt: true,
      winnerPhotoUrl: true, winnerTestimonial: true, winnerConsentAt: true,
    },
  },
} satisfies Prisma.DrawRuleSelect;

const resultSelect = {
  ...resultSelectLegacy,
  result: { select: { ...resultSelectLegacy.result.select, winnerPublicationUrl: true } },
} satisfies Prisma.DrawRuleSelect;

export type PublicRule = Prisma.DrawRuleGetPayload<{ select: typeof resultSelect }>;

function missingWinnerPublicationColumn(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2022";
}

export async function listRaffles(filter?: PublicStatus, skip = 0, take = 24, category?: string) {
  const now = new Date();
  const states: Partial<Record<PublicStatus, Prisma.RaffleWhereInput>> = {
    todas: {},
    activa: { status: "ACTIVE", salesStartAt: { lte: now }, salesEndAt: { gt: now } },
    proxima: {
      salesEndAt: { gt: now },
      OR: [{ status: "SCHEDULED" }, { status: "ACTIVE", salesStartAt: { gt: now } }],
    },
    finalizada: { OR: [{ status: { in: ["ENDED", "COMPLETED"] } }, { salesEndAt: { lte: now } }] },
    pausada: { status: "PAUSED", salesEndAt: { gt: now } },
  };
  return db.raffle.findMany({
    where: { AND: [published, filter ? states[filter] ?? {} : {}, category ? { category } : {}] },
    orderBy: [{ featured: "desc" }, { drawAt: filter === "finalizada" ? "desc" : "asc" }, { id: "asc" }],
    skip,
    take,
    select: cardSelect,
  });
}

export function getFeaturedRaffle() {
  const now = new Date();
  return db.raffle.findFirst({
    where: {
      ...published,
      featured: true,
      status: { notIn: ["DRAFT", "ENDED", "COMPLETED"] },
      salesEndAt: { gt: now },
    },
    orderBy: [{ drawAt: "asc" }, { id: "asc" }],
    select: cardSelect,
  });
}

export async function listRaffleCategories() {
  const categories = await db.raffle.findMany({
    where: published,
    distinct: ["category"],
    orderBy: { category: "asc" },
    select: { category: true },
  });
  return categories.map(({ category }) => category);
}

export async function getRaffle(slug: string) {
  try {
    return await db.raffle.findFirst({
      where: { ...published, slug },
      select: { ...cardSelect, ticketPackages: true, additionalPrizes: true, earlyBirdPrize: true, earlyBirdDeadline: true, rule: { select: resultSelect } },
    });
  } catch (error) {
    if (!missingWinnerPublicationColumn(error)) throw error;
    const raffle = await db.raffle.findFirst({
      where: { ...published, slug },
      select: { ...cardSelect, rule: { select: resultSelectLegacy } },
    });
    return raffle ? {
      ...raffle,
      ticketPackages: [{ quantity: 1, gift: 0, featured: false }, { quantity: 3, gift: 0, featured: false }, { quantity: 5, gift: 0, featured: true }, { quantity: 10, gift: 0, featured: false }],
      additionalPrizes: [], earlyBirdPrize: null, earlyBirdDeadline: null,
      rule: raffle.rule ? { ...raffle.rule, result: raffle.rule.result ? { ...raffle.rule.result, winnerPublicationUrl: null } : null } : null,
    } : null;
  }
}

export function getCurrentLiveRaffle() {
  const now = new Date();
  return db.raffle.findFirst({
    where: {
      ...published,
      status: "ACTIVE",
      salesStartAt: { lte: now },
      salesEndAt: { gt: now },
      liveUrl: { not: null },
    },
    orderBy: [{ featured: "desc" }, { drawAt: "asc" }, { id: "asc" }],
    select: { id: true, slug: true, name: true, liveUrl: true },
  });
}

export async function listResults(limit = 30) {
  try {
    return await db.drawRule.findMany({
      where: { raffle: { ...published, status: "COMPLETED" }, result: { isNot: null } },
      orderBy: { result: { publishedAt: "desc" } },
      take: limit,
      select: { ...resultSelect, raffle: { select: cardSelect } },
    });
  } catch (error) {
    if (!missingWinnerPublicationColumn(error)) throw error;
    const rules = await db.drawRule.findMany({
      where: { raffle: { ...published, status: "COMPLETED" }, result: { isNot: null } },
      orderBy: { result: { publishedAt: "desc" } },
      take: limit,
      select: { ...resultSelectLegacy, raffle: { select: cardSelect } },
    });
    return rules.map((rule) => ({
      ...rule,
      result: rule.result ? { ...rule.result, winnerPublicationUrl: null } : null,
    }));
  }
}

export async function platformStats() {
  const [raffles, winners, tickets, checked] = await Promise.all([
    db.raffle.count({ where: published }),
    db.drawResult.count({ where: { winnerMask: { not: null }, rule: { raffle: { ...published, status: "COMPLETED" } } } }),
    db.reservedNumber.count({ where: { status: "PAID", raffle: published } }),
    db.drawResult.count({ where: { checkedAt: { not: null }, rule: { raffle: { ...published, status: "COMPLETED" } } } }),
  ]);
  return { raffles, winners, tickets, checked };
}

export async function verifiedOrganizations() {
  return db.organization.findMany({
    where: { suspendedAt: null, identityVerifiedAt: { not: null } },
    orderBy: { name: "asc" },
    take: 8,
    select: orgSelect,
  });
}

export async function getOrganization(slug: string) {
  const organization = await db.organization.findFirst({
    where: { slug, suspendedAt: null },
    select: {
      ...orgSelect, createdAt: true,
      raffles: { where: published, select: cardSelect, orderBy: { drawAt: "desc" }, take: 24 },
      _count: { select: { raffles: { where: { status: "COMPLETED" } } } },
    },
  });
  if (!organization) return null;
  const [tickets, winners] = await Promise.all([
    db.reservedNumber.count({ where: { status: "PAID", raffle: { ...published, organization: { slug, suspendedAt: null } } } }),
    db.drawResult.count({ where: { winnerMask: { not: null }, rule: { raffle: { status: "COMPLETED", organization: { slug, suspendedAt: null } } } } }),
  ]);
  return { ...organization, tickets, winners };
}

export async function paymentChoices(slug: string) {
  return db.paymentMethod.findMany({
    where: {
      active: true,
      type: "TRANSFER",
      organization: { suspendedAt: null, raffles: { some: { slug, status: "ACTIVE" } } },
    },
    select: { id: true, label: true, type: true },
    orderBy: { label: "asc" },
  });
}
