import { Landmark, TicketCheck } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { DemoNotice } from "@/components/site";
import { dateLabel, money, numberLabel } from "@/lib/format";
import { getReceipt } from "@/lib/reservations";
import { WhatsAppIcon } from "@/components/contact";
import { parsePaymentDestination } from "@/lib/payment-destination";
import { ShareButton } from "@/components/share-button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tu apartado", robots: { index: false, follow: false } };

export default async function Receipt({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const receipt = await getReceipt(token);
  if (!receipt) notFound();
  const reserved = receipt.status === "RESERVED";
  const qrUrl = process.env.PUBLIC_ORIGIN
    ? new URL("/verificar?folio=" + encodeURIComponent(receipt.folio), process.env.PUBLIC_ORIGIN).toString()
    : null;
  const qr = qrUrl ? await QRCode.toDataURL(qrUrl, { width: 176, margin: 1 }) : null;
  const supportPhone = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.replace(/\D/g, "");
  const rawChannelUrl = process.env.NEXT_PUBLIC_WHATSAPP_CHANNEL_URL;
  const channelUrl = (() => {
    try {
      const url = new URL(rawChannelUrl ?? "");
      return url.protocol === "https:" && ["whatsapp.com", "www.whatsapp.com", "chat.whatsapp.com"].includes(url.hostname) ? url.toString() : null;
    } catch { return null; }
  })();
  const destination = parsePaymentDestination(receipt.instructions);
  const message = encodeURIComponent([
    "🎟️ *APARTADO DE BOLETOS*",
    "Hola, quiero reportar mi pago.",
    "👤 Nombre: " + receipt.buyer.name,
    "🎫 Rifa: " + receipt.raffle.name,
    "🏆 Premio: " + receipt.raffle.prize,
    "🔢 Números: " + receipt.numbers.map((number) => numberLabel(number, receipt.raffle.numberWidth)).join(", "),
    "🧾 Folio: " + receipt.folio,
    "💰 Total: " + money(receipt.totalCents) + " MXN",
    "🏦 Método: " + receipt.paymentLabel,
    "✍️ Referencia de transferencia: " + receipt.buyer.name,
    receipt.buyerNote ? "💬 Comentario: " + receipt.buyerNote : "",
  ].filter(Boolean).join("\n"));
  const whatsappUrl = supportPhone && supportPhone.length >= 10 && supportPhone.length <= 15
    ? "https://wa.me/" + supportPhone + "?text=" + message
    : null;
  const title = {
    RESERVED: "Números apartados", PAYMENT_PENDING: "En revisión", PAID: "Pago confirmado",
    EXPIRED: "El apartado venció", CANCELLED: "Apartado cancelado", REFUNDED: "Apartado reembolsado",
  }[receipt.status];
  return <section className="wrap section narrow standalone">
    <Link className="text-link back-link" href={"/rifas/" + receipt.raffle.slug}>Volver a la rifa</Link>
    <article className="surface verification-result">
      <div className="receipt-status">
        <span className="result-icon"><TicketCheck size={28} aria-hidden="true" /></span>
        <h1>{title}</h1>
      </div>
      <p>{receipt.raffle.name}</p>
      {receipt.raffle.demo && <DemoNotice>Demostración · No realices ningún pago</DemoNotice>}
      <div className="receipt-numbers">{receipt.numbers.map((number) => <span key={number}>#{numberLabel(number, receipt.raffle.numberWidth)}</span>)}</div>
      {receipt.status === "PAID" && <div className="ticket-share-actions">
        <a className="button button-dark" href={`/apartados/${encodeURIComponent(token)}/ticket-image`}>Descargar imagen de mis boletos</a>
        <ShareButton title={receipt.raffle.name} text={`Ya tengo mis boletos para ${receipt.raffle.name}.`} url={`${process.env.PUBLIC_ORIGIN ?? "https://suerte-clara.vercel.app"}/apartados/${encodeURIComponent(token)}`} />
        <a className="button button-whatsapp" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`Ya tengo mis boletos para ${receipt.raffle.name}: ${process.env.PUBLIC_ORIGIN ?? "https://suerte-clara.vercel.app"}/apartados/${token}`)}`}>Compartir por WhatsApp</a>
      </div>}
      {qr && qrUrl && <div className="ticket-qr reservation-qr">
        {/* eslint-disable-next-line @next/next/no-img-element -- This QR always points to the original reservation folio. */}
        <img src={qr} width={176} height={176} alt="Código QR de verificación del folio de apartado" />
        <p>Este QR queda ligado a tu folio y seguirá siendo el mismo después de confirmar el pago.</p>
        <Link className="text-link" href={qrUrl}>Abrir este mismo folio</Link>
      </div>}
      <dl className="facts">
        <div><dt>Folio</dt><dd className="folio">{receipt.folio}</dd></div>
        <div><dt>Precio por boleto</dt><dd>{money(receipt.unitPriceCents)} MXN</dd></div>
        <div><dt>Boletos asignados</dt><dd>{receipt.quantity}{receipt.quantity > receipt.paidQuantity ? ` (${receipt.paidQuantity} pagados y ${receipt.quantity - receipt.paidQuantity} de regalo)` : ""}</dd></div>
        <div><dt>Total</dt><dd><strong>{money(receipt.totalCents)} MXN</strong></dd></div>
        <div><dt>{reserved ? "Paga antes de" : "Vigencia"}</dt><dd>{dateLabel(receipt.expiresAt, true)}</dd></div>
        {reserved && <div><dt>Método</dt><dd>{receipt.paymentLabel}</dd></div>}
      </dl>
      {reserved && <section className="deposit-destination-card" aria-labelledby="deposit-destination-title">
        <div className="deposit-destination-heading">
          <span className="deposit-destination-icon"><Landmark size={22} aria-hidden="true" /></span>
          <div><p className="eyebrow">DEPÓSITO MANUAL</p><h2 id="deposit-destination-title">Datos para tu depósito</h2></div>
        </div>
        <div className="deposit-destination-method"><span>Método de depósito</span><strong>{receipt.paymentLabel}</strong></div>
        {destination.bank || destination.holder || destination.accountNumber || destination.clabe ? <dl className="deposit-account-details">
          {destination.bank && <div><dt>Banco</dt><dd>{destination.bank}</dd></div>}
          {destination.holder && <div><dt>Titular</dt><dd>{destination.holder}</dd></div>}
          {destination.accountNumber && <div><dt>Número de cuenta</dt><dd>{destination.accountNumber}</dd></div>}
          {destination.clabe && <div><dt>CLABE interbancaria</dt><dd>{destination.clabe}</dd></div>}
          <div className="deposit-reference"><dt>Concepto / referencia</dt><dd>{receipt.buyer.name}</dd></div>
          {destination.notes && <div className="deposit-account-notes"><dt>Indicaciones</dt><dd>{destination.notes}</dd></div>}
          {destination.extra.map((line, index) => <div key={index}><dt>Información adicional</dt><dd>{line}</dd></div>)}
        </dl> : <div className="deposit-destination-details">{receipt.instructions || "El organizador compartirá los datos de depósito por WhatsApp."}</div>}
        <p className="deposit-destination-note">Realiza el depósito antes de que venza tu apartado. Después, comparte tu comprobante por WhatsApp.</p>
      </section>}
      {reserved && <p className="payment-reference-note">Escribe tu nombre como concepto o referencia de la transferencia. Al avisar por WhatsApp, comparte también tu folio de apartado.</p>}
      {reserved && <p className="muted">Tu apartado está pendiente de pago y revisión. Conserva este enlace para consultar su estado.</p>}
      {reserved && whatsappUrl && <>
        <a className="button button-whatsapp" href={whatsappUrl} target="_blank" rel="noreferrer">
          <WhatsAppIcon size={21} /> Continuar por WhatsApp
        </a>
        <p className="muted">Si necesitas enviar un comprobante, abre el chat y adjunta la imagen con el botón de clip o “+” de WhatsApp.</p>
      </>}
      {channelUrl && <a className="button button-outline" href={channelUrl} target="_blank" rel="noreferrer">Unirme al canal de difusión</a>}
      <Link className="button button-outline" href={"/verificar?folio=" + receipt.folio}>Consultar estado</Link>
    </article>
  </section>;
}
