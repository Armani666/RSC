import { ImageResponse } from "next/og";
import { getReceipt } from "@/lib/reservations";
import { dateLabel, money, numberLabel } from "@/lib/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const receipt = await getReceipt((await params).token);
  if (!receipt || receipt.status !== "PAID") return new Response("Boleto confirmado no encontrado.", { status: 404 });
  return new ImageResponse(<div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: 62, background: "#f6f4e9", color: "#173c2d", justifyContent: "space-between" }}>
    <div style={{ display: "flex", fontSize: 26, color: "#5c725e" }}>SUERTE CLARA · BOLETO CONFIRMADO</div>
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", fontSize: 48, fontWeight: 700 }}>{receipt.raffle.name}</div>
      <div style={{ display: "flex", fontSize: 32 }}>Premio: {receipt.raffle.prize}</div>
      <div style={{ display: "flex", fontSize: 29, color: "#77983b" }}>Números: {receipt.numbers.map((number) => "#" + numberLabel(number, receipt.raffle.numberWidth)).join(" · ")}</div>
    </div>
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 25 }}><span>{money(receipt.unitPriceCents)} MXN por boleto</span><span>Sorteo: {dateLabel(receipt.raffle.drawAt)}</span></div>
  </div>, { width: 1200, height: 630, headers: { "Content-Disposition": "attachment; filename=mis-boletos-suerte-clara.png", "Cache-Control": "no-store" } });
}
