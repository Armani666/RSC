import Link from "next/link";
import Form from "next/form";
import { headers } from "next/headers";
import { BadgeCheck, ExternalLink, Radio, Search, ShieldQuestion, Ticket } from "lucide-react";
import { db } from "@/lib/db";
import { DomainError } from "@/lib/errors";
import { rateLimit, requestMeta } from "@/lib/http";
import { isRaffleNumberPaid } from "@/lib/verification";
import { youtubeEmbedUrl } from "@/lib/youtube";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sorteos en vivo" };

export default async function LivePage({ searchParams }: { searchParams: Promise<{ rifa?: string; numero?: string }> }) {
  const { rifa, numero } = await searchParams;
  const raffles = await db.raffle.findMany({
    where: {
      ...(rifa ? { slug: rifa } : {}),
      status: { notIn: ["DRAFT", "COMPLETED"] },
      liveUrl: { not: null },
      organization: { suspendedAt: null },
    },
    orderBy: [{ featured: "desc" }, { drawAt: "asc" }],
    select: { id: true, slug: true, name: true, prize: true, liveUrl: true, startNumber: true, endNumber: true },
  });
  const streams = raffles.flatMap((raffle) => {
    const embedUrl = youtubeEmbedUrl(raffle.liveUrl);
    return embedUrl ? [{ ...raffle, embedUrl }] : [];
  });

  let numberCheck: "PAID" | "NOT_PAID" | "INVALID" | undefined;
  if (typeof numero === "string") {
    const parsed = /^\d{1,9}$/.test(numero) ? Number(numero) : NaN;
    const stream = streams.find(({ slug }) => slug === rifa);
    if (!stream || !Number.isSafeInteger(parsed) || parsed < stream.startNumber || parsed > stream.endNumber) {
      numberCheck = "INVALID";
    } else {
      try {
        const trace = requestMeta(await headers());
        await rateLimit("live-number-check", trace.ipHash, 40);
        numberCheck = await isRaffleNumberPaid(stream.slug, parsed) ? "PAID" : "NOT_PAID";
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
        numberCheck = "INVALID";
      }
    }
  }

  return <section className="wrap section standalone live-page">
    <div className="page-heading">
      <p className="eyebrow live-eyebrow"><Radio size={17} aria-hidden="true" /> TRANSMISIONES OFICIALES</p>
      <h1>Sorteos en vivo</h1>
      <p>Consulta las transmisiones que cada organizador haya agregado a sus rifas.</p>
    </div>
    {streams.length ? <div className="live-stream-list">{streams.map((stream) => <article className="live-stream-card" key={stream.id}>
      <div className="live-stream-heading"><div><p className="eyebrow">RIFA</p><h2>{stream.name}</h2><p>{stream.prize}</p></div>
        <Link className="button button-outline" href={`/rifas/${stream.slug}`}><Ticket size={17} />Ver rifa</Link></div>
      <div className="live-player"><iframe src={stream.embedUrl} title={`Transmisión en vivo de ${stream.name}`}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        referrerPolicy="strict-origin-when-cross-origin" allowFullScreen loading="lazy" /></div>
      <section className="live-number-check" aria-labelledby={`number-check-${stream.slug}`}>
        <div><h3 id={`number-check-${stream.slug}`}>Verifica el número ganador</h3>
          <p>Comprueba si corresponde a un boleto pagado y válido. Esta consulta no muestra datos personales.</p></div>
        <Form action="/en-vivo" className="live-number-form">
          <input type="hidden" name="rifa" value={stream.slug} />
          <label>Número
            <input name="numero" type="number" inputMode="numeric" min={stream.startNumber} max={stream.endNumber}
              required defaultValue={typeof numero === "string" && rifa === stream.slug ? numero : ""} placeholder="Escribe el número" />
          </label>
          <button className="button button-dark" type="submit"><Search size={17} aria-hidden="true" />Verificar pago</button>
        </Form>
        {typeof numero === "string" && rifa === stream.slug && numberCheck && <p className={`live-number-result ${numberCheck === "PAID" ? "paid" : "unpaid"}`} role="status">
          {numberCheck === "PAID" ? <><BadgeCheck size={19} aria-hidden="true" />El número #{numero} tiene un boleto pagado y válido.</>
            : numberCheck === "NOT_PAID" ? <><ShieldQuestion size={19} aria-hidden="true" />No encontramos un boleto pagado y válido para el número #{numero}.</>
              : <>No pudimos verificar ese número. Revisa el dato e inténtalo de nuevo.</>}
        </p>}
      </section>
      <a className="live-external-link" href={stream.liveUrl!} target="_blank" rel="noreferrer">
        <ExternalLink size={17} aria-hidden="true" />Abrir transmisión en YouTube
      </a>
    </article>)}</div> : <div className="admin-empty live-empty"><Radio size={30} /><h2>Aún no hay transmisiones programadas</h2>
      <p>El organizador agregará el enlace de YouTube en la edición de la rifa cuando tenga lista su transmisión.</p>
      <Link className="button button-outline" href="/rifas">Explorar rifas</Link></div>}
  </section>;
}
