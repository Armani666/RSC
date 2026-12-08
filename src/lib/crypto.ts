import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

type KeyFamily = "ACCESS" | "TICKET";

export function keyFor(family: KeyFamily, id: string): Buffer | null {
  const entries: unknown = JSON.parse(process.env[family + "_KEYS"] ?? "{}");
  if (!entries || typeof entries !== "object" || !Object.hasOwn(entries, id)) return null;
  const value = (entries as Record<string, unknown>)[id];
  return typeof value === "string" && /^[a-f0-9]{64}$/i.test(value) ? Buffer.from(value, "hex") : null;
}

export function activeKey(family: KeyFamily) {
  const id = process.env[family + "_KEY_ID"];
  if (!id || !keyFor(family, id)) throw new Error("Falta una clave activa para " + family);
  return id;
}

export const hash = (value: string) => createHash("sha256").update(value).digest("hex");

export function privateHash(value: string) {
  const key = process.env.RATE_LIMIT_KEY;
  if (!key || !/^[a-f0-9]{64}$/i.test(key)) throw new Error("Falta RATE_LIMIT_KEY");
  return createHmac("sha256", Buffer.from(key, "hex")).update(value).digest("hex");
}

export function reservationToken(reservationId: string, keyId: string) {
  const key = keyFor("ACCESS", keyId);
  if (!key) throw new Error("Clave de acceso no disponible");
  return createHmac("sha256", key).update("reservation-v1:" + reservationId).digest("base64url");
}

export function publicFolio(prefix: "RF" | "SC") {
  return prefix + "-" + randomBytes(10).toString("hex").toUpperCase();
}

type TicketFields = {
  id: string;
  raffleId: string;
  number: number;
  paymentId: string;
  issuedAt: Date;
  version: number;
};

export function signTicket(ticket: TicketFields, keyId: string) {
  const key = keyFor("TICKET", keyId);
  if (!key) throw new Error("Clave de firma no disponible");
  const canonical = JSON.stringify([
    ticket.id, ticket.raffleId, ticket.number, ticket.paymentId,
    ticket.issuedAt.toISOString(), ticket.version,
  ]);
  return createHmac("sha256", key).update("ticket-v1:" + canonical).digest("hex");
}

export function hasValidSignature(ticket: TicketFields & { keyId: string; signature: string }) {
  if (!/^[a-f0-9]{64}$/.test(ticket.signature) || !keyFor("TICKET", ticket.keyId)) return false;
  const expected = signTicket(ticket, ticket.keyId);
  return timingSafeEqual(Buffer.from(ticket.signature, "hex"), Buffer.from(expected, "hex"));
}

export function ticketQrToken(ticketId: string, keyId: string) {
  const key = keyFor("TICKET", keyId);
  if (!key) throw new Error("Clave de verificación no disponible");
  return createHmac("sha256", key).update("ticket-qr-v1:" + ticketId).digest("base64url");
}
