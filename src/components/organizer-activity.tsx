import { dateLabel } from "@/lib/format";
import { listOrganizerActivity } from "@/lib/organizer";

type Entries = Awaited<ReturnType<typeof listOrganizerActivity>>;

function jsonText(value: unknown, key: string) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  const field = (value as Record<string, unknown>)[key];
  return typeof field === "string" || typeof field === "number" ? String(field) : "";
}

function eventTitle(action: string) {
  const titles: Record<string, string> = {
    "raffle.created": "Rifa creada", "raffle.updated": "Rifa actualizada",
    "payment.confirmed": "Pago confirmado y boletos emitidos",
    "reservation.expired": "Apartado vencido", "winner.story.updated": "Testimonio del ganador actualizado",
    "reservation.created": "Nuevo apartado",
  };
  return titles[action] ?? action.replace(/[._]/g, " ");
}

export function OrganizerActivity({ entries, empty = "Todavía no hay movimientos registrados." }: { entries: Entries; empty?: string }) {
  if (!entries.length) return <p className="admin-activity-empty">{empty}</p>;
  return <ol className="admin-activity-list">{entries.map((entry) => {
    const detail = jsonText(entry.next, "name") || jsonText(entry.next, "raffleName") ||
      (entry.action === "payment.confirmed" ? `${jsonText(entry.next, "quantity")} boleto(s)` : "");
    return <li key={entry.id}>
      <span className="admin-activity-dot" aria-hidden="true" />
      <div className="admin-activity-copy"><strong>{eventTitle(entry.action)}</strong>{detail && <span className="admin-activity-detail">{detail}</span>}
        <small><span>{entry.actorEmail}</span><span aria-hidden="true">·</span><time dateTime={entry.createdAt.toISOString()}>{dateLabel(entry.createdAt, true)}</time></small></div>
    </li>;
  })}</ol>;
}
