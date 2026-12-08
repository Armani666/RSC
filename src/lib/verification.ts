import type { Prisma } from "@prisma/client";
import { hasValidSignature, hash, ticketQrToken } from "./crypto";
import { db } from "./db";

const ticketSelect = {
  id: true, raffleId: true, number: true, paymentId: true, issuedAt: true, folio: true,
  version: true, keyId: true, signature: true, status: true,
  tokens: { where: { revokedAt: null }, select: { tokenHash: true } },
  raffle: {
    select: {
      name: true, slug: true, status: true, numberWidth: true, image: true,
      organization: { select: { suspendedAt: true, demo: true } },
      rule: { select: { result: { select: { winningNumber: true } } } },
    },
  },
  payment: {
    select: {
      status: true, confirmedAt: true, amountCents: true,
      reservation: { select: { id: true, raffleId: true, status: true, totalCents: true, customer: { select: { name: true, phone: true } } } },
    },
  },
  allocation: { select: { number: true, status: true, reservationId: true } },
} satisfies Prisma.DigitalTicketSelect;

export type Verification =
  | { status: "NOT_FOUND" | "INVALID" }
  | {
      status: "VALID" | "PAYMENT_PENDING" | "CANCELLED" | "REVOKED";
      kind: "TICKET" | "RESERVATION";
      folio: string;
      raffle: string;
      slug: string;
      image: string;
      buyerName: string;
      buyerPhoneMasked: string;
      numbers: number[];
      width: number;
      date: string;
      resultPublished: boolean;
      demo: boolean;
      qrToken?: string;
    };

function maskPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.length > 2 ? "•".repeat(digits.length - 2) + digits.slice(-2) : "••••";
}

export function normalizeReference(raw: string) {
  const value = raw.trim();
  if (value.length > 500) return "";
  let reference = value;
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      if (url.pathname !== "/verificar") return "";
      reference = url.searchParams.get("folio") ?? "";
    } catch {
      return "";
    }
  }
  return /^(SC|RF)-[a-f0-9]{20}$/i.test(reference) ? reference.toUpperCase() : reference;
}

export async function verifyReference(raw: string): Promise<Verification> {
  const reference = normalizeReference(raw);
  if (/^RF-[A-F0-9]{20}$/.test(reference)) {
    const reservation = await db.reservation.findFirst({
      where: { folio: reference, raffle: { status: { not: "DRAFT" }, organization: { suspendedAt: null } } },
      select: {
        id: true, status: true, createdAt: true, expiresAt: true, folio: true, quantity: true, totalCents: true,
        customer: { select: { name: true, phone: true } },
        raffle: {
          select: { name: true, slug: true, numberWidth: true, status: true, image: true,
            organization: { select: { demo: true } }, rule: { select: { result: { select: { winningNumber: true } } } } },
        },
        payment: { select: { status: true, confirmedAt: true, amountCents: true,
          tickets: { select: { number: true, status: true, allocation: { select: { number: true, status: true, reservationId: true } } } } } },
      },
    });
    if (!reservation) return { status: "NOT_FOUND" };
    if (reservation.status === "PAID") {
      const payment = reservation.payment;
      const tickets = payment?.tickets ?? [];
      const confirmed = payment?.status === "CONFIRMED" && payment.confirmedAt &&
        payment.amountCents === reservation.totalCents &&
        tickets.length === reservation.quantity && tickets.every((ticket) => ticket.status === "VALID" &&
          ticket.allocation.status === "PAID" && ticket.allocation.number === ticket.number &&
          ticket.allocation.reservationId === reservation.id);
      if (!confirmed) return { status: "INVALID" };
      return {
        status: "VALID", kind: "RESERVATION", folio: reservation.folio,
        raffle: reservation.raffle.name, slug: reservation.raffle.slug, image: reservation.raffle.image,
        buyerName: reservation.customer.name,
        buyerPhoneMasked: maskPhone(reservation.customer.phone),
        numbers: tickets.map(({ number }) => number).sort((a, b) => a - b), width: reservation.raffle.numberWidth,
        date: payment!.confirmedAt!.toISOString(),
        resultPublished: reservation.raffle.status === "COMPLETED" && Boolean(reservation.raffle.rule?.result),
        demo: reservation.raffle.organization.demo,
      };
    }
    const pending = reservation.status === "PAYMENT_PENDING" ||
      (reservation.status === "RESERVED" && reservation.expiresAt > new Date());
    return {
      status: pending ? "PAYMENT_PENDING" : "CANCELLED", kind: "RESERVATION",
      folio: reservation.folio, raffle: reservation.raffle.name, slug: reservation.raffle.slug,
      image: reservation.raffle.image, buyerName: reservation.customer.name,
      buyerPhoneMasked: maskPhone(reservation.customer.phone),
      numbers: [], width: reservation.raffle.numberWidth, date: reservation.createdAt.toISOString(),
      resultPublished: false, demo: reservation.raffle.organization.demo,
    };
  }

  const isToken = /^[A-Za-z0-9_-]{43}$/.test(reference);
  if (!isToken && !/^SC-[A-F0-9]{20}$/.test(reference)) return { status: "NOT_FOUND" };
  const ticket = isToken
    ? (await db.verificationToken.findUnique({
        where: { tokenHash: hash(reference) },
        select: { revokedAt: true, ticket: { select: ticketSelect } },
      }))
    : null;
  const record = isToken ? ticket?.ticket : await db.digitalTicket.findUnique({
    where: { folio: reference }, select: ticketSelect,
  });
  if (!record || record.raffle.status === "DRAFT" || record.raffle.organization.suspendedAt) {
    return { status: "NOT_FOUND" };
  }

  let status: "VALID" | "CANCELLED" | "REVOKED" = "VALID";
  if (!hasValidSignature(record)) return { status: "INVALID" };
  if (record.status === "REVOKED" || ticket?.revokedAt) status = "REVOKED";
  else if (record.status === "CANCELLED") status = "CANCELLED";
  else if (
    !record.payment.confirmedAt || record.payment.status !== "CONFIRMED" ||
    record.payment.reservation.status !== "PAID" || record.allocation.status !== "PAID" ||
    record.allocation.number !== record.number ||
    record.allocation.reservationId !== record.payment.reservation.id ||
    record.payment.reservation.raffleId !== record.raffleId ||
    record.payment.amountCents !== record.payment.reservation.totalCents
  ) return { status: "INVALID" };

  const result: Verification = {
    status, kind: "TICKET", folio: record.folio, raffle: record.raffle.name, slug: record.raffle.slug,
    image: record.raffle.image, buyerName: record.payment.reservation.customer.name,
    buyerPhoneMasked: maskPhone(record.payment.reservation.customer.phone),
    numbers: [record.number], width: record.raffle.numberWidth, date: record.issuedAt.toISOString(),
    resultPublished: record.raffle.status === "COMPLETED" && Boolean(record.raffle.rule?.result),
    demo: record.raffle.organization.demo,
  };
  if (status === "VALID") {
    const token = ticketQrToken(record.id, record.keyId);
    if (record.tokens.some(({ tokenHash }) => tokenHash === hash(token))) result.qrToken = token;
  }
  return result;
}

export async function isRaffleNumberPaid(slug: string, number: number) {
  if (!/^[a-z0-9-]{1,120}$/.test(slug) || !Number.isSafeInteger(number) || number < 0 || number > 999_999_999) return false;
  const allocation = await db.reservedNumber.findFirst({
    where: {
      number,
      raffle: { slug, status: { notIn: ["DRAFT", "COMPLETED"] }, liveUrl: { not: null }, organization: { suspendedAt: null } },
    },
    select: {
      number: true, status: true, reservationId: true,
      tickets: { select: {
        id: true, raffleId: true, number: true, paymentId: true, issuedAt: true, version: true, keyId: true, signature: true, status: true,
        payment: { select: {
          status: true, confirmedAt: true, amountCents: true,
          reservation: { select: { id: true, raffleId: true, status: true, totalCents: true } },
        } },
      } },
    },
  });
  const ticket = allocation?.tickets[0];
  if (!allocation || allocation.status !== "PAID" || !allocation.reservationId || !ticket || ticket.status !== "VALID" ||
    ticket.number !== allocation.number || !hasValidSignature(ticket) || ticket.payment.status !== "CONFIRMED" ||
    !ticket.payment.confirmedAt || ticket.payment.amountCents !== ticket.payment.reservation.totalCents ||
    ticket.payment.reservation.status !== "PAID" || ticket.payment.reservation.id !== allocation.reservationId ||
    ticket.payment.reservation.raffleId !== ticket.raffleId) return false;
  return true;
}

export async function getPaidNumberContact(organizationId: string, raffleId: string, number: number) {
  const allocation = await db.reservedNumber.findFirst({
    where: { organizationId, raffleId, number },
    select: {
      number: true, status: true, reservationId: true,
      tickets: { select: {
        id: true, raffleId: true, number: true, paymentId: true, issuedAt: true, version: true, keyId: true, signature: true, status: true,
        payment: { select: {
          status: true, confirmedAt: true, amountCents: true,
          reservation: { select: { id: true, raffleId: true, status: true, totalCents: true, customer: { select: { name: true, phone: true } } } },
        } },
      } },
    },
  });
  const ticket = allocation?.tickets[0];
  if (!allocation || allocation.status !== "PAID" || !allocation.reservationId || !ticket || ticket.status !== "VALID" ||
    ticket.number !== allocation.number || !hasValidSignature(ticket) || ticket.payment.status !== "CONFIRMED" ||
    !ticket.payment.confirmedAt || ticket.payment.amountCents !== ticket.payment.reservation.totalCents ||
    ticket.payment.reservation.status !== "PAID" || ticket.payment.reservation.id !== allocation.reservationId ||
    ticket.payment.reservation.raffleId !== ticket.raffleId) return null;
  return ticket.payment.reservation.customer;
}
