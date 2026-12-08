import { BadgeCheck, Trophy } from "lucide-react";
import Link from "next/link";
import { dateLabel, numberLabel } from "@/lib/format";
import type { PublicRule, RaffleCard } from "@/lib/catalog";
import { WinnerStory } from "@/components/winner-story";

export function ResultCard({ rule }: { rule: PublicRule & { raffle: RaffleCard } }) {
  const result = rule.result;
  if (!result) return null;
  const { raffle } = rule;
  return <article className={`result-card${raffle.organization.demo ? " result-card-demo" : ""}`}>
    <span className="result-icon"><Trophy size={25} aria-hidden="true" /></span>
    <div>
      <p className="eyebrow">{dateLabel(result.publishedAt)}</p>
      <h3>{raffle.name}</h3>
      <p>{result.winnerMask ?? "Sin ganador publicado"} · #{numberLabel(result.winningNumber, raffle.numberWidth)}</p>
    </div>
    <WinnerStory raffleName={raffle.name} photoUrl={result.winnerPhotoUrl} testimonial={result.winnerTestimonial} consentAt={result.winnerConsentAt} />
    {!raffle.organization.demo && result.checkedAt && <span className="identity"><BadgeCheck size={16} aria-hidden="true" />
      Resultado verificado</span>}
    <Link className="button button-outline" href={"/resultados/" + raffle.slug}>Comprueba el resultado</Link>
    {result.winnerPublicationUrl && <a className="button button-outline" href={result.winnerPublicationUrl} target="_blank" rel="noreferrer">Ver publicación del ganador</a>}
  </article>;
}
