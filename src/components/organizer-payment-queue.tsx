import { MessageCircle } from "lucide-react";
import { confirmReservationPayment } from "@/app/organizador/actions";
import { listPendingReservations } from "@/lib/organizer";
import { dateLabel, money, numberLabel } from "@/lib/format";

type Pending = Awaited<ReturnType<typeof listPendingReservations>>;

export function OrganizerPaymentQueue({ reservations, returnTo = "/organizador" }: { reservations: Pending; returnTo?: string }) {
  if (!reservations.length) return <div className="admin-empty"><MessageCircle size={30} aria-hidden="true" />
    <h2>No hay pagos pendientes</h2><p>Los nuevos apartados aparecerán aquí para que revises el depósito y confirmes el boleto.</p></div>;
  return <div className="payment-review-list">{reservations.map((reservation) => {
    const phone = reservation.customer.phone.replace(/\D/g, "");
    const customerMessage = encodeURIComponent("Hola " + reservation.customer.name + ", revisamos tu apartado " + reservation.folio + " de " + reservation.raffle.name + ".");
    return <article className="surface payment-review-card" key={reservation.id}>
      <div className="payment-review-top"><div><span className="payment-pending-tag">Pendiente de confirmar</span><h3>{reservation.customer.name}</h3>
        <p>{reservation.raffle.name} · {dateLabel(reservation.createdAt, true)}</p></div><strong>{money(reservation.totalCents)} MXN</strong></div>
      <dl className="payment-review-facts">
        <div><dt>Folio</dt><dd className="folio">{reservation.folio}</dd></div>
        <div><dt>Números</dt><dd>{reservation.numbers.map(({ number }) => numberLabel(number, reservation.raffle.numberWidth)).join(", ")}</dd></div>
        <div><dt>Método</dt><dd>{reservation.paymentLabel}</dd></div>
        <div><dt>Vence</dt><dd>{dateLabel(reservation.expiresAt, true)}</dd></div>
        <div><dt>WhatsApp</dt><dd>{reservation.customer.phone}</dd></div>
        {reservation.buyerNote && <div className="payment-review-note"><dt>Comentario</dt><dd>{reservation.buyerNote}</dd></div>}
      </dl>
      {phone.length >= 10 && <a className="text-link payment-whatsapp" href={"https://wa.me/" + phone + "?text=" + customerMessage} target="_blank" rel="noreferrer">
        <MessageCircle size={17} aria-hidden="true" /> Contactar por WhatsApp
      </a>}
      <form className="confirm-payment-form" action={confirmReservationPayment}>
        <input type="hidden" name="reservationId" value={reservation.id} />
        <input type="hidden" name="returnTo" value={returnTo} />
        <label className="consent-check"><input type="checkbox" name="confirmFunds" required />Confirmo que el dinero ya aparece acreditado en la cuenta.</label>
        <button className="button button-dark" type="submit">Confirmar pago y emitir boletos</button>
      </form>
    </article>;
  })}</div>;
}
