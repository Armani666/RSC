import { CalendarDays, ShieldCheck, Ticket } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NumberSelector } from "@/components/number-selector";
import { RaffleGallery } from "@/components/raffle-gallery";
import { DirectPurchaseButton } from "@/components/direct-purchase-button";
import { DrawCountdown } from "@/components/draw-countdown";
import { DemoNotice, Identity, Status } from "@/components/site";
import { availability, availabilitySummary, recentRaffleActivity } from "@/lib/availability";
import { getRaffle, paymentChoices, publicStatus } from "@/lib/catalog";
import { DomainError } from "@/lib/errors";
import { dateLabel, integer, money, numberLabel } from "@/lib/format";
import { parseTicketPackages } from "@/lib/ticket-packages";
import { MobilePurchaseBar } from "@/components/mobile-purchase-bar";
import { ShareButton } from "@/components/share-button";
import { ResultProof } from "@/components/result-proof";
import { evidenceSite, parseEvidenceUrl } from "@/lib/evidence";

export const dynamic = "force-dynamic";

export default async function RafflePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const raffle = await getRaffle(slug);
  if (!raffle) notFound();
  const status = publicStatus(raffle);
  const [choices, initial, summary, activity] = status === "activa"
    ? await Promise.all([
        paymentChoices(slug),
        availability(slug).catch((error: unknown) => {
          if (error instanceof DomainError) return null;
          throw error;
        }),
        availabilitySummary(slug).catch((error: unknown) => {
          if (error instanceof DomainError) return null;
          throw error;
        }),
        recentRaffleActivity(slug).catch((error: unknown) => {
          if (error instanceof DomainError) return [];
          throw error;
        }),
      ])
    : [[], null, null, []];
  const result = raffle.status === "COMPLETED" ? raffle.rule?.result : null;
  const resultRule = result ? raffle.rule : null;
  const evidenceUrl = result?.evidenceUrl && parseEvidenceUrl(result.evidenceUrl) ? result.evidenceUrl : null;
  const evidenceName = evidenceUrl ? evidenceSite(evidenceUrl) : null;

  return <div className="wrap section detail">
    {status === "activa" && <MobilePurchaseBar priceCents={raffle.priceCents} />}
    <Link href="/rifas" className="text-link back-link">Todas las rifas</Link>
    <section className="detail-hero">
      <div className="detail-image">
        <RaffleGallery cover={raffle.image} photos={raffle.gallery} alt={raffle.prize} />
        <Status status={status} />
      </div>
      <div className="detail-intro">
        <p className="eyebrow">{raffle.category}</p>
        <h1>{raffle.name}</h1>
        <p>{raffle.description}</p>
        {Array.isArray(raffle.additionalPrizes) && raffle.additionalPrizes.map((entry, index) => {
          if (!entry || typeof entry !== "object") return null;
          const prize = entry as { name?: unknown; rule?: unknown };
          return <p key={index}><strong>Premio adicional: {String(prize.name ?? "")}</strong> — {String(prize.rule ?? "")}</p>;
        })}
        {raffle.earlyBirdPrize && raffle.earlyBirdDeadline && <p><strong>Premio por compra anticipada:</strong> {raffle.earlyBirdPrize}. Paga antes del {dateLabel(raffle.earlyBirdDeadline, true)}.</p>}
        <div className="detail-meta">
          <span><CalendarDays size={19} aria-hidden="true" /> Sorteo: {dateLabel(result?.observedAt ?? raffle.drawAt)}</span>
          <span><Ticket size={19} aria-hidden="true" /> {integer.format(raffle.totalNumbers)} números</span>
        </div>
        {status === "activa" && <DrawCountdown drawAt={raffle.salesEndAt.toISOString()} label="Cierre de venta" />}
        {status !== "finalizada" && <DrawCountdown drawAt={raffle.drawAt.toISOString()} label="Tiempo para el sorteo"
          finishedMessage="El sorteo ya ocurrió." />}
        <div className="detail-price"><strong>{money(raffle.priceCents)}</strong> MXN por boleto</div>
        <div className="raffle-share-actions">
          <ShareButton title={raffle.name} text={`${raffle.prize} · ${money(raffle.priceCents)} MXN por boleto · Sorteo ${dateLabel(result?.observedAt ?? raffle.drawAt)}`} url={`${process.env.PUBLIC_ORIGIN ?? "https://suerte-clara.vercel.app"}/rifas/${raffle.slug}`} />
          <a className="button button-whatsapp" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${raffle.name}: ${raffle.prize}. ${money(raffle.priceCents)} MXN por boleto. Sorteo ${dateLabel(raffle.drawAt)}. ${process.env.PUBLIC_ORIGIN ?? "https://suerte-clara.vercel.app"}/rifas/${raffle.slug}`)}`}>Compartir por WhatsApp</a>
        </div>
        {raffle.directSaleEnabled && <DirectPurchaseButton raffleName={raffle.name} prize={raffle.prize} priceCents={raffle.directSalePriceCents} />}
        {status === "activa" && <a className="button button-dark" href="#numeros"><Ticket size={18} aria-hidden="true" />Ver paquetes y elegir números</a>}
        {status === "activa" && choices.length > 0 && <div className="payment-badges" aria-label="Métodos de pago disponibles">
          <span>Opciones de depósito</span>{choices.map((choice) => <span className="payment-badge" key={choice.id}>{choice.label}</span>)}
        </div>}
        {result && <Link className="button button-dark" href="#comprobacion-resultado">Comprueba el resultado tú mismo</Link>}
        {raffle.organization.demo && <DemoNotice />}
      </div>
    </section>
    {summary && <section className="raffle-sales-stats" aria-label="Disponibilidad de boletos">
      <div><strong>{integer.format(summary.available)}</strong><span>Quedan boletos</span></div>
      <div className="sales-progress"><progress value={summary.sold} max={summary.total} aria-label={Math.floor(summary.sold / summary.total * 100) + "% vendido"} /><span>{Math.floor(summary.sold / summary.total * 100)}% vendido</span></div>
      {activity.length > 0 && <ol className="raffle-activity">{activity.map((entry, index) => <li key={`${entry.name}-${index}`}><strong>{entry.name}</strong>{entry.city && <span> · {entry.city}</span>} {entry.action} {entry.quantity} {entry.quantity === 1 ? "boleto" : "boletos"} <small>{entry.ago}</small></li>)}</ol>}
    </section>}
    <div className="detail-columns">
      {status === "activa" ? <NumberSelector slug={slug} start={raffle.startNumber} end={raffle.endNumber}
        width={raffle.numberWidth} priceCents={raffle.priceCents} max={raffle.maxPerBuyer}
        reserveMinutes={raffle.reserveMinutes} methods={choices} initial={initial} demo={raffle.organization.demo}
        ticketPackages={parseTicketPackages(raffle.ticketPackages)} />
      : result && resultRule ? <section className="surface detail-closed detail-result-proof">
        <ResultProof sourceLabel={resultRule.sourceLabel} method={resultRule.method} digits={resultRule.digits} registeredAt={resultRule.lockedAt}
          rawValue={result.rawValue} winningNumber={result.winningNumber} numberWidth={raffle.numberWidth} winnerLabel={result.winnerMask}
          evidenceUrl={evidenceUrl} evidenceName={evidenceName} />
        <Link className="text-link" href={"/resultados/" + raffle.slug}>Ver datos técnicos y huella</Link>
      </section>
      : <section className="surface detail-closed">
        <h2>{result ? "Resultado publicado" : status === "proxima" ? "Próxima rifa" : "Apartados cerrados"}</h2>
        {result ? <>
          <p>Número ganador <strong>#{numberLabel(result.winningNumber, raffle.numberWidth)}</strong></p>
          <Link className="text-link" href={"/resultados/" + slug}>Comprueba el resultado tú mismo</Link>
        </> : <p>{status === "proxima" ? "Los apartados abren el " + dateLabel(raffle.salesStartAt, true) : "Esta rifa ya no está aceptando apartados."}</p>}
      </section>}
      <aside className="detail-aside">
        <section className="surface">
          <h2>Organización</h2>
          <Link className="text-link org-name" href={"/organizaciones/" + raffle.organization.slug}>{raffle.organization.name}</Link>
          {raffle.organization.identityVerifiedAt && <Identity demo={raffle.organization.demo} />}
        </section>
        <section className="surface">
          <h2><ShieldCheck size={21} aria-hidden="true" />Regla del sorteo</h2>
          {raffle.rule ? <><p>{raffle.rule.method}</p><p className="muted">{raffle.rule.sourceLabel}</p>
            <p className="muted">Registrada el {dateLabel(raffle.rule.lockedAt)}</p></>
            : <p>La regla del sorteo aún no está disponible.</p>}
        </section>
      </aside>
    </div>
  </div>;
}
