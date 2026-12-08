import { ImageResponse } from "next/og";
import { getRaffle } from "@/lib/catalog";
import { dateLabel, money } from "@/lib/format";

export const alt = "Información de la rifa en Suerte Clara";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function OpenGraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const raffle = await getRaffle((await params).slug);
  if (!raffle) return new ImageResponse(<div style={{ display: "flex", width: "100%", height: "100%", background: "#173c2d", color: "white", alignItems: "center", justifyContent: "center", fontSize: 58 }}>Suerte Clara</div>, size);
  return new ImageResponse(<div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: 72, background: "#f6f4e9", color: "#173c2d", justifyContent: "space-between" }}>
    <div style={{ display: "flex", fontSize: 26, color: "#5c725e" }}>SUERTE CLARA · RIFAS DIGITALES</div>
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", fontSize: 30, color: "#77983b" }}>{raffle.category}</div>
      <div style={{ display: "flex", fontSize: 64, fontWeight: 700 }}>{raffle.name}</div>
      <div style={{ display: "flex", fontSize: 36 }}>Premio: {raffle.prize}</div>
    </div>
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 30 }}><span>{money(raffle.priceCents)} MXN por boleto</span><span>Sorteo: {dateLabel(raffle.drawAt)}</span></div>
  </div>, size);
}
