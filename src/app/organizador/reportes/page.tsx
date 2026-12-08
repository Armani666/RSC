import Link from "next/link";
import { Download, ExternalLink, ReceiptText, Trash2 } from "lucide-react";
import { deleteUnpaidMovement } from "@/app/organizador/actions";
import { ConfirmActionForm } from "@/components/confirm-action-form";
import { requireOrganizer } from "@/lib/organizer";
import { db } from "@/lib/db";
import { dateLabel, money, numberLabel } from "@/lib/format";
import { paramsFromRecord, parseReportFilters, reportWhere } from "@/lib/organizer-reports";

export const metadata = { title: "Reportes y depósitos" };
const statuses = [
  ["ALL", "Todos los estados"], ["RESERVED", "Apartados"], ["PAYMENT_PENDING", "Pago pendiente"],
  ["PAID", "Pagados"], ["EXPIRED", "Vencidos"], ["CANCELLED", "Cancelados"], ["REFUNDED", "Reembolsados"],
] as const;
const statusLabel: Record<string, string> = Object.fromEntries(statuses.slice(1));
const PAGE_SIZE = 100;

export default async function OrganizerReportsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const organizer = await requireOrganizer();
  const rawQuery = await searchParams;
  const params = paramsFromRecord(rawQuery);
  const filters = parseReportFilters(params);
  const raffles = await db.raffle.findMany({
    where: { organizationId: organizer.organizationId }, orderBy: { createdAt: "desc" },
    select: { id: true, name: true },
  });
  if (!filters) return <section className="organizer-page"><div className="admin-page-heading"><div><p className="eyebrow">CONTROL Y EXPORTACIÓN</p><h1>Reportes y depósitos</h1></div></div>
    <p className="form-error" role="alert">Uno de los filtros no es válido. Quita los filtros y vuelve a intentar.</p><Link className="button button-outline" href="/organizador/reportes">Limpiar filtros</Link></section>;

  const where = reportWhere(organizer.organizationId, filters);
  const paidAllowed = filters.status === "ALL" || filters.status === "PAID";
  const pendingAllowed = filters.status === "ALL" || filters.status === "RESERVED" || filters.status === "PAYMENT_PENDING";
  const splitWhere = { ...reportWhere(organizer.organizationId, { ...filters, status: "ALL" }), status: "PAID" as const };
  const [total, paid, pending, rows, splitByRaffle] = await Promise.all([
    db.reservation.aggregate({ where, _count: { _all: true } }),
    paidAllowed ? db.reservation.aggregate({ where: { ...where, status: "PAID" }, _sum: { totalCents: true, quantity: true } }) : null,
    pendingAllowed ? db.reservation.aggregate({
      where: { ...where, status: { in: ["RESERVED", "PAYMENT_PENDING"] }, expiresAt: { gt: new Date() } },
      _sum: { totalCents: true }, _count: { _all: true },
    }) : null,
    db.reservation.findMany({
      where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (filters.page - 1) * PAGE_SIZE, take: PAGE_SIZE,
      select: {
        id: true, folio: true, createdAt: true, expiresAt: true, status: true, quantity: true, totalCents: true, paymentLabel: true,
        customer: { select: { name: true, phone: true } }, raffle: { select: { id: true, name: true, numberWidth: true } },
        payment: { select: { id: true } },
        numbers: { orderBy: { number: "asc" }, select: { number: true } },
      },
    }),
    db.reservation.groupBy({
      by: ["raffleId"], where: splitWhere,
      _sum: { totalCents: true }, _count: { _all: true },
    }),
  ]);
  const splitTotal = splitByRaffle.reduce((sum, group) => sum + (group._sum.totalCents ?? 0n), 0n);
  const firstShare = splitTotal / 2n;
  const secondShare = splitTotal - firstShare;
  const raffleNames = new Map(raffles.map(({ id, name }) => [id, name]));
  const totalPages = Math.max(1, Math.ceil(total._count._all / PAGE_SIZE));
  const exportParams = new URLSearchParams(params);
  exportParams.delete("pagina");
  const exportHref = "/api/organizador/reportes?" + exportParams.toString();
  const pageHref = (page: number) => {
    const next = new URLSearchParams(params);
    next.set("pagina", String(page));
    return "/organizador/reportes?" + next.toString();
  };

  return <section className="organizer-page">
    <div className="admin-page-heading"><div><p className="eyebrow">CONTROL Y EXPORTACIÓN</p><h1>Reportes y depósitos</h1>
      <p>Filtra apartados y pagos por rifa, estado o periodo. Las cifras se actualizan con esos filtros.</p></div>
      <a className="button button-dark" href={exportHref}><Download size={18} aria-hidden="true" />Exportar CSV</a></div>
    {rawQuery.eliminacion === "ok" && <p className="organizer-feedback" role="status">Movimiento eliminado y sus números liberados.</p>}
    {rawQuery.eliminacion === "protegida" && <p className="form-error" role="alert">Ese movimiento ya tiene un pago o boletos asociados y se conserva en el historial.</p>}
    <form className="report-filters surface" action="/organizador/reportes">
      <label>Rifa<select name="rifa" defaultValue={filters.raffleId}><option value="">Todas las rifas</option>
        {raffles.map((raffle) => <option key={raffle.id} value={raffle.id}>{raffle.name}</option>)}</select></label>
      <label>Estado<select name="estado" defaultValue={filters.status}>{statuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label>Desde<input type="date" name="desde" defaultValue={filters.from} /></label>
      <label>Hasta<input type="date" name="hasta" defaultValue={filters.to} /></label>
      <div className="report-filter-actions"><button className="button button-dark" type="submit">Aplicar filtros</button><Link className="text-link" href="/organizador/reportes">Limpiar</Link></div>
    </form>
    <div className="report-stats">
      <article><span>Apartados encontrados</span><strong>{total._count._all.toLocaleString("es-MX")}</strong><small>Con los filtros actuales</small></article>
      <article><span>Depósitos confirmados</span><strong>{money(paid?._sum.totalCents ?? 0n)} MXN</strong><small>{(paid?._sum.quantity ?? 0).toLocaleString("es-MX")} boletos pagados</small></article>
      <article><span>Por revisar</span><strong>{money(pending?._sum.totalCents ?? 0n)} MXN</strong><small>{pending?._count._all ?? 0} pagos pendientes vigentes</small></article>
    </div>
    <section className="report-split surface" aria-labelledby="report-split-title">
      <div className="report-table-heading"><div><h2 id="report-split-title">Reparto 50/50</h2>
        <p>Solo pagos confirmados; no descuenta gastos. Respeta los filtros de rifa y fechas.</p></div></div>
      <div className="report-split-totals">
        <article><span>Parte 1 · 50%</span><strong>{money(firstShare)} MXN</strong></article>
        <article><span>Parte 2 · 50%</span><strong>{money(secondShare)} MXN</strong></article>
      </div>
      {splitByRaffle.length ? <div className="report-table-scroll"><table className="report-table"><thead><tr>
        <th>Rifa</th><th>Cobrado</th><th>Parte 1 · 50%</th><th>Parte 2 · 50%</th><th>Pagos</th>
      </tr></thead><tbody>{splitByRaffle.map((group) => {
        const amount = group._sum.totalCents ?? 0n;
        const partOne = amount / 2n;
        return <tr key={group.raffleId}>
          <td>{raffleNames.get(group.raffleId) ?? "Rifa"}</td><td>{money(amount)} MXN</td>
          <td>{money(partOne)} MXN</td><td>{money(amount - partOne)} MXN</td><td>{group._count._all}</td>
        </tr>;
      })}</tbody></table></div> : <p className="muted">Aún no hay pagos confirmados para repartir con esos filtros.</p>}
    </section>
    <div className="report-table-heading"><div><h2>Movimientos</h2><p>{rows.length ? `Mostrando ${((filters.page - 1) * PAGE_SIZE) + 1}–${((filters.page - 1) * PAGE_SIZE) + rows.length} de ${total._count._all}` : "No hay movimientos con esos filtros."}</p></div>
      <Link className="text-link" href="/organizador/pagos">Ir a confirmar pagos</Link></div>
    {rows.length ? <div className="report-table-scroll"><table className="report-table"><thead><tr>
      <th>Fecha</th><th>Rifa</th><th>Cliente</th><th>Folio</th><th>Números</th><th>Método</th><th>Estado</th><th>Total</th><th></th>
    </tr></thead><tbody>{rows.map((row) => <tr key={row.id}>
      <td>{dateLabel(row.createdAt, true)}</td><td>{row.raffle.name}</td><td>{row.customer.name}<small>{row.customer.phone}</small></td>
      <td className="folio">{row.folio}</td><td>{row.numbers.map(({ number }) => numberLabel(number, row.raffle.numberWidth)).join(", ")}</td>
      <td>{row.paymentLabel}</td><td><span className={`report-status report-status-${row.status.toLowerCase()}`}>{statusLabel[row.status]}</span></td>
      <td>{money(row.totalCents)} MXN</td><td className="report-row-actions"><Link href={`/organizador/rifas/${row.raffle.id}`} aria-label={`Editar ${row.raffle.name}`}><ExternalLink size={17} /></Link>
        {row.status !== "PAID" && !row.payment && <ConfirmActionForm action={deleteUnpaidMovement} message={`¿Eliminar el movimiento ${row.folio}? Sus números quedarán disponibles de nuevo.`}><input type="hidden" name="reservationId" value={row.id} /><button className="icon-danger-button" type="submit" aria-label={`Eliminar movimiento ${row.folio}`} title="Eliminar movimiento"><Trash2 size={16} /></button></ConfirmActionForm>}
        {(row.status === "PAID" || row.payment) && <small className="delete-protected-note">Con pago</small>}
      </td>
    </tr>)}</tbody></table></div> : <div className="admin-empty"><ReceiptText size={30} /><h2>Sin movimientos</h2><p>Prueba otro estado, periodo o rifa.</p></div>}
    {totalPages > 1 && <nav className="report-pagination" aria-label="Páginas del reporte">
      {filters.page > 1 ? <Link className="button button-outline" href={pageHref(filters.page - 1)}>Anterior</Link> : <span />}
      <span>Página {filters.page} de {totalPages}</span>
      {filters.page < totalPages ? <Link className="button button-outline" href={pageHref(filters.page + 1)}>Siguiente</Link> : <span />}
    </nav>}
  </section>;
}
