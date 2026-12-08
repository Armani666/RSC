import Link from "next/link";
import { BarChart3, CalendarClock, ClipboardCheck, Plus, Radio, Settings2, Ticket, Trophy } from "lucide-react";
import { OrganizerActivity } from "@/components/organizer-activity";
import { listOrganizerActivity, listOrganizerRaffles, listPendingReservations, requireOrganizer } from "@/lib/organizer";
import { db } from "@/lib/db";
import { dateLabel, money } from "@/lib/format";

export const metadata = { title: "Panel de administración" };

const raffleStatus: Record<string, string> = {
  DRAFT: "Borrador", SCHEDULED: "Programada", ACTIVE: "Activa", PAUSED: "Pausada", ENDED: "Venta cerrada", COMPLETED: "Finalizada",
};

export default async function OrganizerPage() {
  const organizer = await requireOrganizer();
  const [raffles, pending, paid, activity, paymentMethodCount] = await Promise.all([
    listOrganizerRaffles(organizer.organizationId),
    listPendingReservations(organizer.organizationId),
    db.reservation.aggregate({ where: { organizationId: organizer.organizationId, status: "PAID" }, _sum: { totalCents: true }, _count: { _all: true } }),
    listOrganizerActivity(organizer.organizationId, 10),
    db.paymentMethod.count({ where: { organizationId: organizer.organizationId, active: true, type: "TRANSFER" } }),
  ]);
  const activeRaffles = raffles.filter(({ status }) => status === "ACTIVE").length;
  return <section className="organizer-page dashboard-page">
    {organizer.role !== "OPERATOR" && paymentMethodCount === 0 && <div className="form-error" role="alert">Configura al menos un método de pago antes de activar una rifa. <Link className="text-link" href="/organizador/metodos-de-pago">Agregar método de pago</Link></div>}
    <div className="dashboard-welcome"><div><p className="eyebrow">RESUMEN DE TU ORGANIZACIÓN</p><h1>{organizer.organizationName}</h1>
      <p>Administra tus rifas, revisa los pagos y mantén actualizado el sitio desde aquí.</p></div>
      {organizer.role !== "OPERATOR" && <Link className="button button-dark" href="/organizador/rifas/nueva"><Plus size={18} />Crear rifa</Link>}
    </div>
    <div className="dashboard-stats">
      <article><span className="dashboard-stat-icon"><Ticket size={20} /></span><div><small>Rifas en tu cuenta</small><strong>{raffles.length}</strong><span>{activeRaffles} activas</span></div></article>
      <article><span className="dashboard-stat-icon pending"><ClipboardCheck size={20} /></span><div><small>Pagos por revisar</small><strong>{pending.length}</strong><span>apartados vigentes</span></div></article>
      <article><span className="dashboard-stat-icon paid"><Ticket size={20} /></span><div><small>Boletos pagados</small><strong>{paid._count._all}</strong><span>apartados confirmados</span></div></article>
      <article><span className="dashboard-stat-icon revenue"><BarChart3 size={20} /></span><div><small>Total confirmado</small><strong>{money(paid._sum.totalCents ?? 0n)}</strong><span>MXN en pagos</span></div></article>
    </div>
    <div className="dashboard-shortcuts">
      <Link className="dashboard-shortcut" href="/organizador/rifas"><Settings2 size={20} /><span><strong>Administrar rifas</strong><small>Editar fotos, textos, precios y fechas</small></span></Link>
      <Link className="dashboard-shortcut" href="/organizador/pagos"><ClipboardCheck size={20} /><span><strong>Confirmar depósitos</strong><small>Revisar cada apartado y emitir boletos</small></span><b>{pending.length}</b></Link>
      <Link className="dashboard-shortcut" href="/organizador/en-vivo"><Radio size={20} /><span><strong>Configurar En vivo</strong><small>Agregar o quitar transmisión por rifa</small></span></Link>
      <Link className="dashboard-shortcut" href="/organizador/reportes"><BarChart3 size={20} /><span><strong>Ver estadísticas</strong><small>Filtrar movimientos y exportar CSV</small></span></Link>
      {organizer.role !== "OPERATOR" && <Link className="dashboard-shortcut" href="/organizador/ganadores"><Trophy size={20} /><span><strong>Fotos de ganadores</strong><small>Administrar testimonios y ver su historial</small></span></Link>}
    </div>
    <div className="dashboard-lower">
      <section className="dashboard-section"><div className="dashboard-section-heading"><div><p className="eyebrow">ESTADO ACTUAL</p><h2>Tus rifas</h2></div><Link className="text-link" href="/organizador/rifas">Ver todas</Link></div>
        {raffles.length ? <div className="dashboard-raffle-list">{raffles.slice(0, 6).map((raffle) => <article key={raffle.id}>
          <div><strong>{raffle.name}</strong><small>{raffle.prize}{raffle.featured ? " · Principal en portada" : ""}</small>
            <small>Ingresos: {money(raffle.confirmedRevenueCents)} · {raffle.estimatedProfitCents === null ? "Costo pendiente" : `Utilidad estimada: ${money(raffle.estimatedProfitCents)}`}</small></div>
          <span className="organizer-status">{raffleStatus[raffle.status]}</span><small className="dashboard-draw"><CalendarClock size={15} />{dateLabel(raffle.drawAt)}</small>
          {organizer.role !== "OPERATOR" && <Link className="text-link" href={`/organizador/rifas/${raffle.id}`}>Editar</Link>}
        </article>)}</div> : <div className="admin-empty"><Ticket size={28} /><h3>Aún no hay rifas</h3>
          {organizer.role !== "OPERATOR" && <Link className="button button-dark" href="/organizador/rifas/nueva">Crear mi primera rifa</Link>}</div>}
      </section>
      <section className="dashboard-section"><div className="dashboard-section-heading"><div><p className="eyebrow">BITÁCORA</p><h2>Actividad reciente</h2></div><Link className="text-link" href="/organizador/actividad">Ver todos los logs</Link></div>
        <OrganizerActivity entries={activity} />
      </section>
    </div>
  </section>;
}
