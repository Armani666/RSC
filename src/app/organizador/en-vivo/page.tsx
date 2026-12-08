import Link from "next/link";
import { ExternalLink, Radio } from "lucide-react";
import { saveRaffleLiveStream } from "@/app/organizador/raffle-actions";
import { requireOrganizer } from "@/lib/organizer";
import { db } from "@/lib/db";
import { getPaidNumberContact } from "@/lib/verification";
import { youtubeEmbedUrl } from "@/lib/youtube";

export const metadata = { title: "Transmisiones en vivo" };

const statusLabels: Record<string, string> = {
  DRAFT: "Borrador", SCHEDULED: "Programada", ACTIVE: "Activa", PAUSED: "Pausada", ENDED: "Venta cerrada", COMPLETED: "Finalizada",
};

export default async function OrganizerLivePage({ searchParams }: {
  searchParams: Promise<{ guardado?: string; error?: string; rifa?: string; numero?: string }>;
}) {
  const organizer = await requireOrganizer();
  const [raffles, query] = await Promise.all([
    db.raffle.findMany({
      where: { organizationId: organizer.organizationId },
      orderBy: [{ featured: "desc" }, { drawAt: "asc" }],
      select: { id: true, slug: true, name: true, status: true, liveUrl: true, startNumber: true, endNumber: true },
    }), searchParams,
  ]);
  const lookupRaffle = raffles.find(({ id }) => id === query.rifa);
  const lookupNumber = typeof query.numero === "string" && /^\d{1,9}$/.test(query.numero) ? Number(query.numero) : NaN;
  const lookupValid = organizer.role !== "OPERATOR" && lookupRaffle && Number.isSafeInteger(lookupNumber) &&
    lookupNumber >= lookupRaffle.startNumber && lookupNumber <= lookupRaffle.endNumber;
  const winnerContact = lookupRaffle && lookupValid
    ? await getPaidNumberContact(organizer.organizationId, lookupRaffle.id, lookupNumber)
    : null;
  return <section className="organizer-page">
    <div className="admin-page-heading"><div><p className="eyebrow">TRANSMISIONES DE TUS RIFAS</p><h1>En vivo</h1>
      <p>Pega el enlace de YouTube de cada sorteo. Al guardarlo, se mostrará en la sección pública En vivo.</p></div>
      <Link className="button button-outline" href="/en-vivo" target="_blank"><ExternalLink size={17} />Ver página pública</Link></div>
    {query.guardado === "ok" && <p className="organizer-feedback" role="status">Enlace de transmisión guardado.</p>}
    {query.error === "enlace" && <p className="form-error" role="alert">Pega un enlace válido de YouTube o deja el campo vacío para quitar la transmisión.</p>}
    {query.error === "rifa" && <p className="form-error" role="alert">No encontramos esa rifa en tu organización.</p>}
    {raffles.length ? <div className="live-admin-list">{raffles.map((raffle) => {
      const streamEmbed = youtubeEmbedUrl(raffle.liveUrl);
      return <article className="live-admin-card" key={raffle.id}>
        <div className="live-admin-card-heading"><div><span className="organizer-status">{statusLabels[raffle.status]}</span><h2>{raffle.name}</h2></div>
          {raffle.liveUrl && <Link className="text-link" href={`/rifas/${raffle.slug}`} target="_blank">Ver rifa pública</Link>}
        </div>
        <form action={saveRaffleLiveStream} className="live-admin-form">
          <input type="hidden" name="raffleId" value={raffle.id} />
          <label>Enlace de YouTube
            <input type="url" name="liveUrl" defaultValue={raffle.liveUrl ?? ""} maxLength={1000} placeholder="https://www.youtube.com/live/XXXXXXXXXXX" readOnly={organizer.role === "OPERATOR"} />
          </label>
          {organizer.role !== "OPERATOR" && <button className="button button-dark" type="submit">Guardar enlace</button>}
        </form>
        {streamEmbed ? <div className="live-admin-preview"><Radio size={17} /> Transmisión configurada y visible en la página pública.</div>
          : <small className="muted">Sin enlace configurado. Al guardarlo, aparecerá en la página pública En vivo.</small>}
        {organizer.role !== "OPERATOR" && <section className="live-admin-lookup">
          <h3>Revisar número ganador (solo administración)</h3>
          <p>Si el boleto está pagado, aquí aparecen los datos del comprador. Nunca se muestran en la página pública.</p>
          <form method="get" action="/organizador/en-vivo" className="live-number-form">
            <input type="hidden" name="rifa" value={raffle.id} />
            <label>Número<input name="numero" type="number" min={raffle.startNumber} max={raffle.endNumber} required
              defaultValue={query.rifa === raffle.id ? query.numero : ""} placeholder="Número ganador" /></label>
            <button className="button button-outline" type="submit">Buscar comprador</button>
          </form>
          {query.rifa === raffle.id && query.numero && <div className="live-admin-lookup-result" role="status">
            {lookupValid && winnerContact
              ? <><strong>Boleto pagado y válido · #{query.numero}</strong><span>Nombre: {winnerContact.name}</span><span>Celular: {winnerContact.phone}</span></>
              : <span>No encontramos un boleto pagado y válido con ese número.</span>}
          </div>}
        </section>}
      </article>;
    })}</div> : <div className="admin-empty"><Radio size={30} /><h2>Aún no hay rifas</h2><p>Crea una rifa y aquí podrás agregar su transmisión.</p></div>}
  </section>;
}
