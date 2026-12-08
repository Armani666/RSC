import Link from "next/link";
import Image from "next/image";
import { ImageIcon, Plus, Ticket } from "lucide-react";
import { requireOrganizer } from "@/lib/organizer";
import { deleteEmptyRaffle, purgeCompletedTestRaffle } from "@/app/organizador/raffle-actions";
import { RaffleDeleteConfirmation } from "@/components/raffle-delete-confirmation";
import { PurgeTestRaffleForm } from "@/components/purge-test-raffle-form";
import { db } from "@/lib/db";
import { dateLabel, money } from "@/lib/format";
import { raffleDeletionBlockReason } from "@/lib/raffle-deletion";

export const metadata = { title: "Administrar rifas" };

const statusLabels: Record<string, string> = {
  DRAFT: "Borrador", SCHEDULED: "Programada", ACTIVE: "Activa", PAUSED: "Pausada", ENDED: "Venta cerrada", COMPLETED: "Finalizada",
};

export default async function ManageRafflesPage({ searchParams }: { searchParams: Promise<{ eliminacion?: string }> }) {
  const organizer = await requireOrganizer();
  const query = await searchParams;
  if (organizer.role === "OPERATOR") return <section className="organizer-page"><h1>Acceso restringido</h1><p>Solicita al propietario permisos para editar las rifas.</p></section>;
  const [raffles, paidByRaffle] = await Promise.all([
    db.raffle.findMany({
      where: { organizationId: organizer.organizationId }, orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
      select: { id: true, name: true, prize: true, image: true, status: true, drawAt: true, priceCents: true, slug: true, featured: true, prizeCostCents: true,
        rule: { select: { id: true, result: { select: { id: true } } } },
        _count: { select: { numbers: true, reservations: true, tickets: true } } },
    }),
    db.reservation.groupBy({
      by: ["raffleId"],
      where: { organizationId: organizer.organizationId, status: "PAID", payment: { is: { status: "CONFIRMED" } } },
      _sum: { totalCents: true },
    }),
  ]);
  const revenueByRaffle = new Map(paidByRaffle.map(({ raffleId, _sum }) => [raffleId, _sum.totalCents ?? 0n]));
  return <section className="organizer-page">
    {query.eliminacion === "ok" && <p className="organizer-feedback" role="status">Rifa eliminada.</p>}
    {query.eliminacion === "protegida" && <p className="form-error" role="alert">No se puede eliminar: quita el destacado o revisa si ya tiene apartados, boletos o resultado publicado.</p>}
    {query.eliminacion === "confirmacion" && <p className="form-error" role="alert">Para borrar los movimientos, escribe el nombre exacto de la rifa y confirma que todo es de prueba.</p>}
    {query.eliminacion === "error" && <p className="form-error" role="alert">No se pudo eliminar la rifa. La base de datos puede necesitar la actualización pendiente; vuelve a intentar después de aplicarla.</p>}
    <div className="admin-page-heading"><div><p className="eyebrow">CONTENIDO DEL SITIO</p><h1>Mis rifas</h1><p>Edita la rifa y revisa ingresos confirmados, costo del premio y utilidad estimada.</p></div>
      <Link className="button button-dark" href="/organizador/rifas/nueva"><Plus size={18} aria-hidden="true" />Crear rifa</Link></div>
    {raffles.length ? <div className="managed-raffle-list">{raffles.map((raffle) => <article className="managed-raffle" key={raffle.id}>
      {(() => {
        const revenue = revenueByRaffle.get(raffle.id) ?? 0n;
        const profit = raffle.prizeCostCents === null ? null : revenue - BigInt(raffle.prizeCostCents);
        return <div className="managed-raffle-financials" aria-label={`Finanzas de ${raffle.name}`}>
          <div><small>Ingresos confirmados</small><strong>{money(revenue)}</strong></div>
          <div><small>Costo del premio</small><strong>{raffle.prizeCostCents === null ? "Por registrar" : money(raffle.prizeCostCents)}</strong></div>
          <div className={profit !== null && profit < 0n ? "loss" : "profit"}><small>Utilidad estimada</small><strong>{profit === null ? "Pendiente" : money(profit)}</strong></div>
        </div>;
      })()}
      <div className="managed-raffle-image"><ImageIcon size={24} aria-hidden="true" /><Image src={raffle.image} alt="" fill unoptimized sizes="116px" /></div>
      <div className="managed-raffle-main"><div className="managed-raffle-title"><h2>{raffle.name}</h2><span className="organizer-status">{statusLabels[raffle.status]}</span>{raffle.featured && <span className="featured-raffle-tag">Principal</span>}</div>
        <p>{raffle.prize}</p><div className="managed-raffle-meta"><span><Ticket size={15} aria-hidden="true" /> {raffle._count.numbers} boletos con historial</span>
          <span>{money(raffle.priceCents)} / boleto</span><span>Sorteo: {dateLabel(raffle.drawAt)}</span></div></div>
      <div className="managed-raffle-actions"><Link className="button button-outline" href={`/organizador/rifas/${raffle.id}`}>Editar</Link>
        <Link className="text-link" href={`/rifas/${raffle.slug}`} target="_blank">Ver página</Link>
        {(() => {
          const block = raffleDeletionBlockReason({ featured: raffle.featured, reservations: raffle._count.reservations,
            numbers: raffle._count.numbers, tickets: raffle._count.tickets, hasResult: Boolean(raffle.rule?.result) });
          return <>
            {block === null && <RaffleDeleteConfirmation action={deleteEmptyRaffle} raffleId={raffle.id} raffleName={raffle.name} hasRule={Boolean(raffle.rule)} />}
            {block === "MOVEMENTS" && <small className="delete-protected-note">Tiene apartados o boletos con historial: protegida.</small>}
            {block === "MOVEMENTS" && raffle.status === "COMPLETED" && !raffle.featured && !raffle.rule?.result && <PurgeTestRaffleForm
              action={purgeCompletedTestRaffle} raffleId={raffle.id} raffleName={raffle.name}
              reservationCount={raffle._count.reservations} numberCount={raffle._count.numbers} ticketCount={raffle._count.tickets} />}
            {block === "RESULT" && <small className="delete-protected-note">Tiene un resultado publicado: protegida.</small>}
            {block === "FEATURED" && <small className="delete-protected-note">Rifa principal: quita el destacado antes de eliminarla.</small>}
          </>;
        })()}
      </div>
    </article>)}</div> : <div className="admin-empty"><Ticket size={32} /><h2>Aún no hay rifas</h2><p>Crea la primera para empezar a preparar tu catálogo.</p>
      <Link className="button button-dark" href="/organizador/rifas/nueva"><Plus size={18} />Crear mi primera rifa</Link></div>}
  </section>;
}
