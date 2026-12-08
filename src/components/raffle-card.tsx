import Link from "next/link";
import { CalendarDays, Ticket } from "lucide-react";
import { type RaffleCard as Raffle, publicStatus } from "@/lib/catalog";
import { DrawCountdown } from "@/components/draw-countdown";
import { dateLabel, integer, money } from "@/lib/format";
import { Status } from "./site";
import { RaffleGallery } from "@/components/raffle-gallery";

export function RaffleCard({ raffle }: { raffle: Raffle }) {
  const status = publicStatus(raffle);
  const percent = (raffle._count.numbers * 100) / raffle.totalNumbers;
  const drawAt = status === "finalizada" ? raffle.rule?.result?.observedAt ?? raffle.drawAt : raffle.drawAt;
  return <article className="raffle-card">
    <div className={"card-image card-" + raffle.category.toLowerCase()}>
      <RaffleGallery cover={raffle.image} photos={raffle.gallery} alt={raffle.prize} compact />
      <Status status={status} />
    </div>
    <div className="card-body">
      <div className="card-meta"><span>{raffle.category}</span><span><CalendarDays size={15} aria-hidden="true" />{dateLabel(drawAt)}</span></div>
      <h3><Link href={"/rifas/" + raffle.slug}>{raffle.name}</Link></h3>
      {status !== "finalizada" && <DrawCountdown drawAt={raffle.drawAt.toISOString()} label="Tiempo para el sorteo"
        finishedMessage="El sorteo ya ocurrió." compact />}
      <div className="card-progress">
        <progress value={raffle._count.numbers} max={raffle.totalNumbers} aria-label="Boletos confirmados" />
        <div><span>{integer.format(raffle._count.numbers)} boletos confirmados</span>
          <strong>{percent > 0 && percent < 1 ? "<1%" : Math.floor(percent) + "%"}</strong></div>
      </div>
      <div className="card-bottom">
        <div><strong>{money(raffle.priceCents)}</strong><span> MXN / boleto</span></div>
        <Link className="button button-card" href={"/rifas/" + raffle.slug}>
          <Ticket size={17} aria-hidden="true" />
          {status === "activa" ? "Ver paquetes y elegir" : status === "finalizada" ? "Ver historial" : "Ver rifa"}
        </Link>
      </div>
    </div>
  </article>;
}
