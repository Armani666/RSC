import Link from "next/link";
import { BadgeCheck, Trophy } from "lucide-react";
import { publishWinnerStory, registerOfficialWinner, saveOfficialEvidence, withdrawOfficialWinner } from "@/app/organizador/actions";
import { WinnerPhotoField } from "@/components/winner-photo-field";
import { ConfirmActionForm } from "@/components/confirm-action-form";
import { listOrganizerActivity, listOrganizerResults, requireOrganizer } from "@/lib/organizer";
import { numberLabel } from "@/lib/format";
import { db } from "@/lib/db";
import { getPaidNumberContact } from "@/lib/verification";

export const metadata = { title: "Ganadores y testimonios" };

export default async function OrganizerWinnersPage({ searchParams }: { searchParams: Promise<{ historia?: string; rifa?: string; numero?: string; publicar?: string; resultado?: string; esperado?: string; evidencia?: string }> }) {
  const organizer = await requireOrganizer();
  if (organizer.role === "OPERATOR") return <section className="organizer-page"><h1>Acceso restringido</h1><p>Solicita permisos para gestionar testimonios.</p></section>;
  const [raffles, query, logs, raffleChoices] = await Promise.all([
    listOrganizerResults(organizer.organizationId), searchParams, listOrganizerActivity(organizer.organizationId, 100),
    db.raffle.findMany({ where: { organizationId: organizer.organizationId }, orderBy: { createdAt: "desc" },
      select: { id: true, name: true, startNumber: true, endNumber: true, numberWidth: true, status: true, liveUrl: true,
        rule: { select: { sourceLabel: true, method: true, digits: true, result: { select: { winningNumber: true } } } } } }),
  ]);
  const selectedRaffle = raffleChoices.find(({ id }) => id === query.rifa);
  const parsedNumber = typeof query.numero === "string" && /^\d{1,9}$/.test(query.numero) ? Number(query.numero) : NaN;
  const validLookup = selectedRaffle && Number.isSafeInteger(parsedNumber) && parsedNumber >= selectedRaffle.startNumber && parsedNumber <= selectedRaffle.endNumber;
  const winnerContact = validLookup
    ? await getPaidNumberContact(organizer.organizationId, selectedRaffle.id, parsedNumber)
    : null;
  const matchesPublishedResult = Boolean(winnerContact && selectedRaffle?.rule?.result?.winningNumber === parsedNumber);
  const winnerLogs = logs.filter(({ action }) => action === "winner.story.updated");
  return <section className="organizer-page">
    <div className="admin-page-heading"><div><p className="eyebrow">RESULTADOS Y CONFIANZA</p><h1>Ganadores</h1>
      <p>Consulta el resultado y administra la foto o testimonio en la rifa correspondiente.</p></div></div>
    {query.historia === "guardada" && <p className="organizer-feedback" role="status">Foto y testimonio guardados. Se reflejan en los resultados públicos.</p>}
    {query.historia === "guardada-sin-enlace" && <p className="organizer-feedback" role="status">La foto y el testimonio se guardaron. El enlace de Instagram no se pudo guardar porque falta actualizar la base de datos.</p>}
    {query.historia === "invalida" && <p className="form-error" role="alert">Revisa el enlace o la imagen y confirma que el ganador autorizó publicar esta información.</p>}
    {query.resultado === "publicado" && <p className="organizer-feedback" role="status">Resultado oficial registrado y publicado. Ya puedes agregar foto, testimonio y evidencia del ganador.</p>}
    {query.resultado === "no-coincide" && <p className="form-error" role="alert">El resultado oficial no produce el número seleccionado{query.esperado ? `; los últimos dígitos dan #${query.esperado}` : ""}. Revisa el valor capturado y la regla de la rifa.</p>}
    {query.resultado === "evidencia" && <p className="form-error" role="alert">Agrega un enlace HTTPS válido a la evidencia oficial de Lotería Nacional.</p>}
    {query.resultado === "regla" && <p className="form-error" role="alert">La regla existente no usa los últimos dígitos. No se registró el resultado para evitar calcular un ganador incorrecto.</p>}
    {query.resultado === "valor" && <p className="form-error" role="alert">El resultado oficial debe contener suficientes dígitos para aplicar la regla de esta rifa.</p>}
    {query.resultado === "sin-boleto" && <p className="form-error" role="alert">El número calculado no corresponde a un boleto pagado y válido. No se publicó el resultado.</p>}
    {query.resultado === "ya-registrado" && <p className="form-error" role="alert">Esta rifa ya tiene un resultado oficial registrado. No se reemplazó.</p>}
    {query.resultado === "rifa" && <p className="form-error" role="alert">La rifa ya no está disponible para registrar un resultado.</p>}
    {query.resultado === "retirado" && <p className="organizer-feedback" role="status">Se retiró el ganador de las páginas públicas. La regla y su huella se conservaron; el historial ya no muestra resultados.</p>}
    {query.resultado === "no-encontrado" && <p className="form-error" role="alert">No encontramos un resultado para retirar.</p>}
    {query.evidencia === "guardada" && <p className="organizer-feedback" role="status">El enlace de evidencia quedó actualizado.</p>}
    {query.evidencia === "invalida" && <p className="form-error" role="alert">Usa un enlace HTTPS de YouTube, Facebook o Lotería Nacional.</p>}
    {query.evidencia === "sin-resultado" && <p className="form-error" role="alert">No encontramos el resultado para actualizar su evidencia.</p>}
    <section className="live-admin-lookup winner-number-lookup" aria-labelledby="winner-number-lookup-title">
      <h2 id="winner-number-lookup-title">Identificar ganador por rifa y número</h2>
      <p>Selecciona la rifa y captura el número que salió. Buscaremos automáticamente si corresponde a un boleto pagado y mostraremos los datos del comprador solo en administración.</p>
      <form method="get" action="/organizador/ganadores" className="live-number-form">
        <label>Rifa<select name="rifa" required defaultValue={query.rifa ?? ""}><option value="" disabled>Selecciona una rifa</option>
          {raffleChoices.map((raffle) => <option key={raffle.id} value={raffle.id}>{raffle.name}</option>)}
        </select></label>
        <label>Número ganador<input name="numero" type="number" min={selectedRaffle?.startNumber} max={selectedRaffle?.endNumber} required defaultValue={query.numero ?? ""} placeholder="Número oficial" /></label>
        <button className="button button-dark" type="submit">Buscar ganador</button>
      </form>
      {query.rifa && query.numero && <div className="live-admin-lookup-result" role="status">
        {validLookup && winnerContact
          ? <><strong>Boleto pagado y válido · #{numberLabel(parsedNumber, selectedRaffle.numberWidth)}</strong><span>Comprador: {winnerContact.name}</span><span>WhatsApp: {winnerContact.phone}</span>
            {matchesPublishedResult
              ? <Link className="button button-dark" href={`/organizador/ganadores?rifa=${selectedRaffle.id}&numero=${parsedNumber}&publicar=${selectedRaffle.id}#${selectedRaffle.id}`}>Publicar ganador</Link>
              : selectedRaffle.rule?.result
                ? <span>El resultado oficial guardado es #{numberLabel(selectedRaffle.rule.result.winningNumber, selectedRaffle.numberWidth)}. El número consultado no coincide.</span>
                : <div className="winner-register-result"><strong>Registrar resultado oficial de Lotería Nacional</strong>
                  {selectedRaffle.rule
                    ? <p>Regla de la rifa: {selectedRaffle.rule.sourceLabel} · {selectedRaffle.rule.method}.</p>
                    : <p>Esta rifa no tenía una regla guardada. Se fijará ahora: últimos {selectedRaffle.numberWidth} dígitos del premio mayor; si no hay boleto pagado, se esperará el siguiente resultado oficial.</p>}
                  <form className="winner-story-form" action={registerOfficialWinner}>
                    <input type="hidden" name="raffleId" value={selectedRaffle.id} />
                    <input type="hidden" name="selectedNumber" value={parsedNumber} />
                    <label>Número completo publicado por Lotería Nacional<input name="rawValue" inputMode="numeric" pattern="[0-9]+" maxLength={32} required placeholder="No escribas el número del boleto" />
                      <small>No pongas el boleto #{numberLabel(parsedNumber, selectedRaffle.numberWidth)}. Escribe el número completo del premio mayor; se tomarán sus últimos {selectedRaffle.rule?.digits ?? selectedRaffle.numberWidth} dígitos y deben dar #{numberLabel(parsedNumber, selectedRaffle.numberWidth)}.</small></label>
                    <label>Enlace a la evidencia oficial<input name="evidenceUrl" type="url" inputMode="url" maxLength={1000} required defaultValue={selectedRaffle.liveUrl ?? ""} placeholder="Pega aquí el enlace del live o la fuente oficial" />
                      <small>{selectedRaffle.liveUrl ? "Usaremos el live configurado para esta rifa; puedes cambiar el enlace." : "Puedes pegar el enlace de la transmisión en vivo o de la fuente oficial."}</small></label>
                    <label className="consent-check"><input type="checkbox" name="confirmOfficialResult" required />Confirmo que capturé el resultado oficial y revisé que los últimos dígitos correspondan al número seleccionado.</label>
                    <button className="button button-dark" type="submit">Registrar resultado y publicar</button>
                  </form>
                </div>}
          </>
          : <span>No encontramos un boleto pagado y válido con ese número en la rifa seleccionada.</span>}
      </div>}
    </section>
    {raffles.length ? <div className="winner-admin-table-wrap"><table className="winner-admin-table"><thead><tr><th>Rifa y premio</th><th>Número ganador</th><th>Testimonio</th><th>Acciones</th></tr></thead><tbody>
      {raffles.map((raffle) => {
        const result = raffle.rule?.result;
        if (!result) return null;
        const raffleLogs = winnerLogs.filter((entry) => entry.resourceId === raffle.id);
        return <tr id={raffle.id} key={raffle.id}>
          <td data-label="Rifa y premio"><strong>{raffle.name}</strong><small>{raffle.prize}</small></td>
          <td data-label="Número ganador"><span className="winner-number"><Trophy size={15} />#{numberLabel(result.winningNumber, raffle.numberWidth)}</span><small>{result.winnerMask ?? "Ganador por identificar"}</small></td>
          <td data-label="Historia del ganador"><span className={`winner-story-state ${result.winnerPhotoUrl || result.winnerTestimonial || result.winnerPublicationUrl ? "published" : "pending"}`}>{result.winnerPhotoUrl || result.winnerTestimonial || result.winnerPublicationUrl ? "Publicado" : "Pendiente"}</span></td>
          <td data-label="Acciones"><details id={raffle.id} open={query.publicar === raffle.id} className="winner-admin-details"><summary className="button button-outline">Editar historia del ganador</summary>
            <form className="surface winner-story-form" action={publishWinnerStory}>
              <input type="hidden" name="raffleId" value={raffle.id} />
              <input type="hidden" name="returnTo" value="/organizador/ganadores" />
              <div className="winner-story-context"><span>TESTIMONIO DE</span><h2>{raffle.name}</h2><p>{raffle.prize}</p>
                <small><Trophy size={15} aria-hidden="true" /> Ganador: #{numberLabel(result.winningNumber, raffle.numberWidth)}{result.winnerMask ? ` · ${result.winnerMask}` : ""}</small>
                <Link className="text-link" href={`/resultados/${raffle.slug}`} target="_blank">Ver resultado público</Link>
              </div>
              <WinnerPhotoField currentImage={result.winnerPhotoUrl}
                allowUploads={process.env.NODE_ENV !== "production" || Boolean(process.env.BLOB_READ_WRITE_TOKEN)} />
              <label>Comentario del ganador<textarea name="testimonial" rows={3} maxLength={500} placeholder="Escribe el comentario con sus palabras." defaultValue={result.winnerTestimonial ?? ""} /></label>
              <label>Publicación de Instagram del ganador <span className="muted">(opcional)</span>
                <input name="winnerPublicationUrl" type="url" inputMode="url" maxLength={1000} placeholder="https://www.instagram.com/p/..." defaultValue={result.winnerPublicationUrl ?? ""} />
                <small>Agrega el enlace a la publicación con evidencia. Aparecerá en el resultado público de esta rifa.</small>
              </label>
              <small>Para retirar la historia, borra el comentario y el enlace, quita la foto y guarda. La regla y el resultado oficial se conservan.</small>
              <label className="consent-check"><input type="checkbox" name="consent" />Confirmo que el ganador autorizó publicar el contenido que conservé.</label>
              <button className="button button-dark" type="submit"><BadgeCheck size={17} />Guardar en resultados</button>
              <small className="winner-admin-history">{raffleLogs.length} cambio(s) en la bitácora.</small>
            </form>
            <form className="winner-evidence-form" action={saveOfficialEvidence}>
              <input type="hidden" name="raffleId" value={raffle.id} />
              <label>Enlace a la fuente del resultado
                <input name="evidenceUrl" type="url" inputMode="url" maxLength={1000} defaultValue={result.evidenceUrl ?? ""} placeholder="https://..." />
                <small>Puedes actualizar o quitar el enlace. El número oficial, el boleto ganador y la regla no se modifican.</small>
              </label>
              <button className="button button-outline" type="submit">Guardar fuente</button>
            </form>
            <ConfirmActionForm action={withdrawOfficialWinner} message={`¿Retirar el resultado oficial de “${raffle.name}”? El ganador dejará de aparecer en la página pública y el historial quedará en cero. Se conservará la regla y su huella. Esta acción no se puede deshacer desde el panel.`} className="winner-withdraw-form">
              <input type="hidden" name="raffleId" value={raffle.id} />
              <button className="button button-danger" type="submit">Retirar ganador y publicación</button>
            </ConfirmActionForm>
          </details>
          </td>
        </tr>;
      })}
    </tbody></table></div> : <div className="admin-empty"><Trophy size={32} /><h2>Aún no hay resultados publicados</h2>
      <p>Cuando una rifa tenga resultado, podrás agregar aquí la foto y el testimonio de su ganador.</p><Link className="button button-outline" href="/organizador/rifas">Ver mis rifas</Link></div>}
  </section>;
}
