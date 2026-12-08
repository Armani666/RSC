import { BadgeCheck, Search, ShieldCheck, ShieldQuestion } from "lucide-react";
import { headers } from "next/headers";
import Image from "next/image";
import Form from "next/form";
import Link from "next/link";
import QRCode from "qrcode";
import { DemoNotice } from "@/components/site";
import { DomainError } from "@/lib/errors";
import { dateLabel, numberLabel } from "@/lib/format";
import { rateLimit, requestMeta } from "@/lib/http";
import { type Verification, verifyReference } from "@/lib/verification";

export const metadata = { title: "Verificar boleto", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const statusLabels = {
  VALID: "Boleto auténtico", PAYMENT_PENDING: "Pago pendiente", CANCELLED: "Apartado o boleto cancelado",
  REVOKED: "Boleto revocado", INVALID: "Boleto inválido", NOT_FOUND: "Folio no encontrado",
};

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ folio?: string }> }) {
  const input = (await searchParams).folio;
  const reference = typeof input === "string" ? input.slice(0, 500) : "";
  let result: Verification | undefined;
  let error: string | undefined;
  if (reference) {
    try {
      const trace = requestMeta(await headers());
      await rateLimit("verify", trace.ipHash, 40);
      result = await verifyReference(reference);
    } catch (failure) {
      if (!(failure instanceof DomainError)) throw failure;
      error = failure.message;
    }
  }

  const qrReference = result && "folio" in result
    ? ("qrToken" in result && result.qrToken ? result.qrToken : result.folio)
    : null;
  const qrUrl = qrReference && process.env.PUBLIC_ORIGIN
    ? new URL("/verificar?folio=" + encodeURIComponent(qrReference), process.env.PUBLIC_ORIGIN).toString() : null;
  const qr = qrUrl ? await QRCode.toDataURL(qrUrl, { width: 144, margin: 1 }) : null;

  return <section className="wrap section narrow standalone verify-page">
    <div className="page-heading">
      <div className="verify-title">
        <span className="verify-icon"><ShieldCheck size={30} aria-hidden="true" /></span>
        <h1>Verificar boleto</h1>
      </div>
      <p>Introduce el folio de tu boleto o apartado. También puedes pegar el enlace de un código QR.</p>
    </div>
    <Form action="/verificar" className="surface verify-form" replace>
      <label htmlFor="folio">Folio o enlace del QR</label>
      <div className="input-inline">
        <input id="folio" name="folio" placeholder="SC-…" maxLength={500} required defaultValue={reference} autoComplete="off" />
        <button className="button button-dark" type="submit"><Search size={18} aria-hidden="true" />Verificar</button>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <Link className="text-link" href="/verificar?folio=SC-5C10A047E0B0139A0027">Probar un boleto de demostración</Link>
    </Form>
    {result && <article className="surface verification-result" aria-live="polite">
      <div className="verification-result-status">
        <span className={"result-icon " + (result.status === "VALID" ? "" : "result-neutral")}>
          {result.status === "VALID" ? <BadgeCheck size={28} aria-hidden="true" /> : <ShieldQuestion size={28} aria-hidden="true" />}
        </span>
        <h2>{"kind" in result && result.kind === "RESERVATION" && result.status === "VALID" ? "Pago confirmado · boletos válidos" : statusLabels[result.status]}</h2>
      </div>
      {"raffle" in result && <>
        {result.demo && <DemoNotice>Boleto de demostración</DemoNotice>}
        <div className="verification-product">
          <Image className="verification-logo" src="/logos/suerte-clara-verde.png" alt="Suerte Clara" width={180} height={90} />
          <Image className="verification-raffle-image" src={result.image} alt={result.raffle} width={720} height={420} unoptimized />
        </div>
        <dl className="facts">
          <div><dt>Rifa</dt><dd><Link href={"/rifas/" + result.slug}>{result.raffle}</Link></dd></div>
          <div><dt>Nombre y apellido(s)</dt><dd>{result.buyerName}</dd></div>
          <div><dt>WhatsApp del cliente</dt><dd>{result.buyerPhoneMasked}</dd></div>
          <div><dt>Folio</dt><dd className="folio">{result.folio}</dd></div>
          {result.numbers.length > 0 && <div><dt>{result.numbers.length === 1 ? "Número" : "Números"}</dt><dd>{result.numbers.map((number) => "#" + numberLabel(number, result.width)).join(", ")}</dd></div>}
          <div><dt>{result.status === "PAYMENT_PENDING" ? "Apartado" : "Emitido"}</dt><dd>{dateLabel(result.date, true)}</dd></div>
          <div><dt>Resultado</dt><dd>{result.resultPublished ? <Link href={"/resultados/" + result.slug}>Publicado</Link> : "Pendiente"}</dd></div>
        </dl>
        {qr && <div className="ticket-qr">
          {/* eslint-disable-next-line @next/next/no-img-element -- The QR is request-specific and already encoded as a small PNG. */}
          <img src={qr} width={144} height={144} alt="Código QR para verificar este boleto" />
          <Link className="text-link" href={qrUrl!}>Abrir verificación del QR</Link>
        </div>}
      </>}
    </article>}
  </section>;
}
