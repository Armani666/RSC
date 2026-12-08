import { OrganizerPaymentQueue } from "@/components/organizer-payment-queue";
import { requireOrganizer } from "@/lib/organizer";
import { listPendingReservations } from "@/lib/organizer";

export const metadata = { title: "Pagos por revisar" };

export default async function OrganizerPaymentsPage({ searchParams }: { searchParams: Promise<{ pago?: string }> }) {
  const organizer = await requireOrganizer();
  const [pending, query] = await Promise.all([listPendingReservations(organizer.organizationId), searchParams]);
  return <section className="organizer-page">
    <div className="admin-page-heading"><div><p className="eyebrow">REVISIÓN MANUAL</p><h1>Pagos por revisar</h1>
      <p>Compara el pago recibido con el folio y el monto antes de confirmarlo.</p></div>
      <span className="admin-count-badge">{pending.length} pendiente{pending.length === 1 ? "" : "s"}</span></div>
    {query.pago === "confirmado" && <p className="organizer-feedback" role="status">Pago confirmado y boletos emitidos.</p>}
    {query.pago === "invalido" && <p className="form-error" role="alert">Confirma solo después de revisar el dinero acreditado.</p>}
    {query.pago === "ya-procesado" && <p className="form-error" role="alert">El apartado venció o ya se procesó. Actualiza la lista.</p>}
    <OrganizerPaymentQueue reservations={pending} returnTo="/organizador/pagos" />
  </section>;
}
