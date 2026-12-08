export function PurgeTestRaffleForm({
  action,
  raffleId,
  raffleName,
  reservationCount,
  numberCount,
  ticketCount,
}: {
  action: (formData: FormData) => void | Promise<void>;
  raffleId: string;
  raffleName: string;
  reservationCount: number;
  numberCount: number;
  ticketCount: number;
}) {
  return <details className="test-raffle-purge">
    <summary>Eliminar rifa y movimientos de prueba</summary>
    <form action={action} className="test-raffle-purge-form">
      <input type="hidden" name="raffleId" value={raffleId} />
      <p>Esto borrará permanentemente la rifa, {reservationCount} apartado(s), {numberCount} número(s), {ticketCount} boleto(s) y los pagos ligados. La acción quedará en la bitácora.</p>
      <label>Escribe el nombre exacto para confirmar
        <input name="confirmedName" required autoComplete="off" maxLength={120} />
      </label>
      <label className="test-raffle-purge-confirm">
        <input type="checkbox" name="confirmedTestData" required />Confirmo que todo lo ligado a “{raffleName}”, incluidos los pagos, es de prueba y se puede borrar.
      </label>
      <button className="button button-danger" type="submit">Borrar rifa de prueba</button>
    </form>
  </details>;
}
