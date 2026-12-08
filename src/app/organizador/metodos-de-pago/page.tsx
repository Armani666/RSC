import { Building2, Landmark, Plus } from "lucide-react";
import { savePaymentMethod } from "@/app/organizador/payment-method-actions";
import { requireOrganizer } from "@/lib/organizer";
import { db } from "@/lib/db";
import { parsePaymentDestination } from "@/lib/payment-destination";

export const metadata = { title: "Transferencias bancarias" };

type ManualMethod = { id: string; label: string; type: "TRANSFER"; instructions: string; active: boolean };

function PaymentMethodForm({ method }: { method?: ManualMethod }) {
  const destination = parsePaymentDestination(method?.instructions);
  return <form className="surface deposit-method-form" action={savePaymentMethod}>
    {method && <input type="hidden" name="id" value={method.id} />}
    <div className="deposit-method-form-heading">
      <span className="deposit-destination-icon"><Landmark size={21} aria-hidden="true" /></span>
      <div><h2>{method ? method.label : "Agregar cuenta bancaria"}</h2>
        <p>{method ? "Actualiza los datos de transferencia que verá quien aparte boletos." : "Configura la cuenta que recibirá las transferencias."}</p></div>
    </div>
    <div className="deposit-method-fields">
      <label>Nombre que verá el cliente
        <input name="label" required minLength={2} maxLength={80} defaultValue={method?.label ?? ""} placeholder="Transferencia bancaria" />
      </label>
    </div>
    <div className="deposit-method-fields">
      <label>Banco<input name="bank" required maxLength={100} defaultValue={destination.bank} placeholder="Nombre del banco" /></label>
      <label>Nombre del titular<input name="holder" required maxLength={120} defaultValue={destination.holder} placeholder="Nombre de quien recibe" /></label>
      <label>Número de cuenta<input name="accountNumber" maxLength={40} defaultValue={destination.accountNumber} placeholder="Opcional si agregas CLABE" /></label>
      <label>CLABE interbancaria<input name="clabe" maxLength={40} defaultValue={destination.clabe} placeholder="18 dígitos" /></label>
    </div>
    <label>Indicaciones adicionales<textarea name="notes" rows={3} maxLength={500} defaultValue={destination.notes} placeholder="Opcional" /></label>
    <small>El concepto de transferencia que verá el cliente será su nombre. El sitio no cobra con tarjeta ni procesa pagos en línea.</small>
    <label className="deposit-method-active"><input type="checkbox" name="active" defaultChecked={method?.active ?? true} />
      Disponible para nuevos apartados</label>
    <button className="button button-dark" type="submit">{method ? "Guardar cambios" : <><Plus size={17} aria-hidden="true" />Agregar método</>}</button>
  </form>;
}

export default async function PaymentMethodsPage({ searchParams }: { searchParams: Promise<{ guardado?: string; error?: string }> }) {
  const organizer = await requireOrganizer();
  if (organizer.role === "OPERATOR") return <section className="organizer-page"><h1>Acceso restringido</h1><p>Solicita al propietario permisos para configurar los depósitos.</p></section>;
  const [methods, query] = await Promise.all([
    db.paymentMethod.findMany({
      where: { organizationId: organizer.organizationId, type: "TRANSFER" },
      orderBy: [{ active: "desc" }, { label: "asc" }],
      select: { id: true, label: true, type: true, instructions: true, active: true },
    }),
    searchParams,
  ]);

  return <section className="organizer-page">
    <div className="admin-page-heading"><div><p className="eyebrow">TRANSFERENCIAS BANCARIAS</p><h1>Datos de transferencia</h1>
      <p>Configura la cuenta que aparecerá al apartar boletos, antes de que el cliente te avise por WhatsApp.</p></div></div>
    {query.guardado === "creado" && <p className="organizer-feedback" role="status">Método agregado.</p>}
    {query.guardado === "actualizado" && <p className="organizer-feedback" role="status">Cambios guardados.</p>}
    {query.error && <p className="form-error" role="alert">Revisa el nombre y los datos de transferencia. No se guardó ningún cambio.</p>}
    <div className="deposit-method-list">
      {methods.map((method) => <PaymentMethodForm key={method.id} method={method as ManualMethod} />)}
      {!methods.length && <div className="admin-empty"><Building2 size={32} /><h2>Aún no hay cuentas configuradas</h2>
        <p>Agrega la cuenta bancaria que quieras mostrar en tus apartados.</p></div>}
      <PaymentMethodForm />
    </div>
  </section>;
}
