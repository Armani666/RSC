import { BadgeCheck, Instagram, Trophy } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getRaffle } from "@/lib/catalog";
import { dateLabel, integer } from "@/lib/format";
import { WinnerStory } from "@/components/winner-story";
import { ResultProof } from "@/components/result-proof";
import { evidenceSite, parseEvidenceUrl } from "@/lib/evidence";

export const dynamic = "force-dynamic";

export default async function ResultDetail({ params }: { params: Promise<{ slug: string }> }) {
  const raffle = await getRaffle((await params).slug);
  const rule = raffle?.rule;
  const result = rule?.result;
  if (!raffle || raffle.status !== "COMPLETED" || !rule || !result) notFound();
  const evidence = result.evidenceUrl && parseEvidenceUrl(result.evidenceUrl) ? result.evidenceUrl : null;
  const evidenceName = evidence ? evidenceSite(evidence) : null;
  return <section className="wrap section narrow standalone">
    <Link className="text-link back-link" href="/resultados">Todos los resultados</Link>
    <article className="surface verification-result">
      <span className="result-icon"><Trophy size={28} aria-hidden="true" /></span>
      <h1>{raffle.name}</h1>
      {raffle.organization.demo ? <span className="demo-result-badge">Resultado de ejemplo</span> : result.checkedAt &&
        <p className="identity"><BadgeCheck size={19} aria-hidden="true" />Resultado verificado</p>}
      <ResultProof sourceLabel={rule.sourceLabel} method={rule.method} digits={rule.digits} registeredAt={rule.lockedAt}
        rawValue={result.rawValue} winningNumber={result.winningNumber} numberWidth={raffle.numberWidth} winnerLabel={result.winnerMask}
        evidenceUrl={evidence} evidenceName={evidenceName} />
      <WinnerStory raffleName={raffle.name} photoUrl={result.winnerPhotoUrl} testimonial={result.winnerTestimonial} consentAt={result.winnerConsentAt} />
      {!result.winnerConsentAt && <p className="winner-story-pending">La foto y el comentario se mostrarán cuando el ganador los comparta con autorización.</p>}
      <details className="result-technical-details">
        <summary>Ver datos técnicos y huella</summary>
        <dl className="facts">
        <div><dt>Premio</dt><dd>{raffle.prize}</dd></div>
        {Array.isArray(raffle.additionalPrizes) && raffle.additionalPrizes.map((entry, index) => {
          if (!entry || typeof entry !== "object") return null;
          const prize = entry as { name?: unknown; rule?: unknown };
          return <div key={index}><dt>Premio adicional: {String(prize.name ?? "")}</dt><dd>{String(prize.rule ?? "")}</dd></div>;
        })}
        {raffle.earlyBirdPrize && <div><dt>Premio por compra anticipada</dt><dd>{raffle.earlyBirdPrize}{raffle.earlyBirdDeadline ? ` · pago antes del ${dateLabel(raffle.earlyBirdDeadline, true)}` : ""}</dd></div>}
        <div><dt>Boletos confirmados</dt><dd>{integer.format(raffle._count.numbers)}</dd></div>
        <div><dt>Resultado utilizado</dt><dd>{result.rawValue}</dd></div>
        <div><dt>Regla</dt><dd>{rule.method}</dd></div>
        <div><dt>Fuente</dt><dd>{rule.sourceLabel}</dd></div>
        <div><dt>Regla registrada</dt><dd>{dateLabel(rule.lockedAt, true)}</dd></div>
        <div><dt>Fecha del sorteo</dt><dd>{dateLabel(result.observedAt, true)}</dd></div>
        <div><dt>Publicación</dt><dd>{dateLabel(result.publishedAt, true)}</dd></div>
        <div><dt>Estado del premio</dt><dd>{result.deliveryStatus}</dd></div>
        {result.deliveredAt && <div><dt>Fecha de entrega</dt><dd>{dateLabel(result.deliveredAt)}</dd></div>}
        <div><dt>Huella de la regla</dt><dd className="rule-hash">{rule.ruleHash}</dd></div>
        </dl>
      </details>
      {result.winnerPublicationUrl && <p><a href={result.winnerPublicationUrl} className="button button-outline" target="_blank" rel="noreferrer"><Instagram size={18} aria-hidden="true" />Ver evidencia en Instagram</a></p>}
      <Link className="button button-outline" href={"/rifas/" + raffle.slug}>Consultar rifa</Link>
    </article>
  </section>;
}
