import type { Prisma, ReservationStatus } from "@prisma/client";

const statuses = new Set<ReservationStatus>(["RESERVED", "PAYMENT_PENDING", "PAID", "EXPIRED", "CANCELLED", "REFUNDED"]);

export type ReportFilters = {
  raffleId: string;
  status: string;
  from: string;
  to: string;
  page: number;
};

export function parseReportFilters(params: URLSearchParams): ReportFilters | null {
  const raffleId = params.get("rifa") ?? "";
  const status = params.get("estado") ?? "ALL";
  const from = params.get("desde") ?? "";
  const to = params.get("hasta") ?? "";
  const rawPage = params.get("pagina") ?? "1";
  const page = /^\d{1,5}$/.test(rawPage) ? Number(rawPage) : 0;
  if ((raffleId && !/^[0-9a-f-]{36}$/i.test(raffleId)) || (status !== "ALL" && !statuses.has(status as ReservationStatus)) ||
    (from && !/^\d{4}-\d{2}-\d{2}$/.test(from)) || (to && !/^\d{4}-\d{2}-\d{2}$/.test(to)) ||
    (from && to && from > to) || page < 1 || page > 10_000) return null;
  return { raffleId, status, from, to, page };
}

export function reportWhere(organizationId: string, filters: ReportFilters): Prisma.ReservationWhereInput {
  const where: Prisma.ReservationWhereInput = { organizationId };
  if (filters.raffleId) where.raffleId = filters.raffleId;
  if (filters.status !== "ALL") where.status = filters.status as ReservationStatus;
  const createdAt: Prisma.DateTimeFilter = {};
  if (filters.from) createdAt.gte = new Date(`${filters.from}T00:00:00-06:00`);
  if (filters.to) {
    const end = new Date(`${filters.to}T00:00:00-06:00`);
    end.setUTCDate(end.getUTCDate() + 1);
    createdAt.lt = end;
  }
  if (filters.from || filters.to) where.createdAt = createdAt;
  return where;
}

export function paramsFromRecord(record: Record<string, string | string[] | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(record)) if (typeof value === "string" && value) params.set(key, value);
  return params;
}

export function csvCell(value: string | number | bigint | Date | null | undefined) {
  let text = value instanceof Date ? value.toISOString() : String(value ?? "");
  if (/^[=+@\-\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
