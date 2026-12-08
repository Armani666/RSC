import { currentOrganizer } from "@/lib/organizer";
import { db } from "@/lib/db";
import { csvCell, parseReportFilters, reportWhere } from "@/lib/organizer-reports";

const statusLabels: Record<string, string> = {
  RESERVED: "Apartado", PAYMENT_PENDING: "Pago pendiente", PAID: "Pagado", EXPIRED: "Vencido",
  CANCELLED: "Cancelado", REFUNDED: "Reembolsado",
};

export async function GET(request: Request) {
  const organizer = await currentOrganizer();
  if (!organizer) return new Response("Inicia sesión para exportar el reporte.", { status: 401 });
  const filters = parseReportFilters(new URL(request.url).searchParams);
  if (!filters) return new Response("Los filtros del reporte no son válidos.", { status: 400 });

  const rows = await db.reservation.findMany({
    where: reportWhere(organizer.organizationId, filters), orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 50_001,
    select: {
      folio: true, createdAt: true, status: true, quantity: true, totalCents: true, paymentLabel: true,
      customer: { select: { name: true, phone: true } }, raffle: { select: { name: true, numberWidth: true } },
      numbers: { orderBy: { number: "asc" }, select: { number: true } },
    },
  });
  if (rows.length > 50_000) return new Response("Hay más de 50,000 filas. Aplica filtros y exporta por partes.", { status: 413 });
  const lines = [
    ["Fecha", "Folio", "Rifa", "Cliente", "WhatsApp", "Números", "Cantidad", "Método", "Estado", "Total MXN"].map(csvCell).join(","),
    ...rows.map((row) => [
      row.createdAt, row.folio, row.raffle.name, row.customer.name, row.customer.phone,
      row.numbers.map(({ number }) => String(number).padStart(row.raffle.numberWidth, "0")).join(" | "),
      row.quantity, row.paymentLabel, statusLabels[row.status], (Number(row.totalCents) / 100).toFixed(2),
    ].map(csvCell).join(",")),
  ];
  return new Response("\uFEFF" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="suerte-clara-reporte.csv"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
