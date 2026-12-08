import type { RaffleStatus } from "@prisma/client";
import { RaffleImageField } from "@/components/raffle-image-field";
import { dateTimeInput } from "@/lib/organizer-formats";
import { RAFFLE_CATEGORIES } from "@/lib/raffle-categories";
import { defaultTicketPackages, parseTicketPackages } from "@/lib/ticket-packages";

export type RaffleEditorValues = {
  id?: string;
  name: string;
  prize: string;
  description: string;
  category: string;
  image: string;
  gallery: string[];
  liveUrl: string | null;
  status: RaffleStatus;
  featured: boolean;
  directSaleEnabled: boolean;
  directSalePriceCents: number | null;
  startNumber: number;
  endNumber: number;
  numberWidth: number;
  priceCents: number;
  prizeCostCents: number | null;
  maxPerBuyer: number;
  reserveMinutes: number;
  salesStartAt: Date;
  salesEndAt: Date;
  drawAt: Date;
  ticketPackages: unknown;
  additionalPrizes: unknown;
  earlyBirdPrize: string | null;
  earlyBirdDeadline: Date | null;
  allocationsExist: boolean;
};

type Props = {
  action: (formData: FormData) => Promise<void>;
  raffle?: RaffleEditorValues;
  error?: string;
  feedback?: string;
};

function addDays(days: number) { return new Date(Date.now() + days * 86_400_000); }

export function RaffleEditorForm({ action, raffle, error, feedback }: Props) {
  const values: RaffleEditorValues = raffle ?? {
    name: "", prize: "", description: "", category: "Vehículos", image: "/imagenes/bronco.webp", gallery: [], liveUrl: null,
    status: "SCHEDULED", featured: false, directSaleEnabled: false, directSalePriceCents: null,
    startNumber: 0, endNumber: 999, numberWidth: 3,
    priceCents: 25_000, prizeCostCents: null, maxPerBuyer: 10, reserveMinutes: 720,
    salesStartAt: addDays(0), salesEndAt: addDays(30), drawAt: addDays(32), allocationsExist: false,
    ticketPackages: defaultTicketPackages, additionalPrizes: [], earlyBirdPrize: null, earlyBirdDeadline: null,
  };
  const price = (values.priceCents / 100).toFixed(2);
  const directSalePrice = values.directSalePriceCents === null ? "" : (values.directSalePriceCents / 100).toFixed(2);
  const prizeCost = values.prizeCostCents === null ? "" : (values.prizeCostCents / 100).toFixed(2);
  const packagesText = parseTicketPackages(values.ticketPackages).map(({ quantity, gift, featured }) => `${quantity}:${gift}${featured ? ":más elegido" : ""}`).join("\n");
  const additionalPrizesText = Array.isArray(values.additionalPrizes) ? values.additionalPrizes.map((item) => {
    if (!item || typeof item !== "object") return "";
    const prize = item as { name?: unknown; rule?: unknown };
    return `${String(prize.name ?? "")} | ${String(prize.rule ?? "")}`;
  }).filter(Boolean).join("\n") : "";
  return <form className="raffle-editor-form" action={action}>
    {values.id && <input type="hidden" name="raffleId" value={values.id} />}
    {error && <p className="form-error" role="alert">{error}</p>}
    {feedback && <p className="organizer-feedback" role="status">{feedback}</p>}

    <section className="editor-section">
      <div className="editor-section-heading"><span>1</span><div><h2>Presentación</h2><p>Lo que verá la gente en la página de la rifa.</p></div></div>
      <div className="editor-fields two-columns">
        <label>Nombre de la rifa<input name="name" required maxLength={100} defaultValue={values.name} placeholder="Ej. Jeep Comanche 4x4" /></label>
        <label>Premio principal<input name="prize" required maxLength={140} defaultValue={values.prize} placeholder="Ej. Jeep Comanche modelo 1989" /></label>
        <label className="editor-wide">Premios adicionales y su regla<textarea name="additionalPrizes" rows={3} defaultValue={additionalPrizesText} placeholder="Motocicleta | Gana el boleto según los últimos 3 dígitos." /><small>Uno por renglón. Escribe el premio, una barra vertical y la regla publicada.</small></label>
        <label>Premio por compra anticipada<input name="earlyBirdPrize" maxLength={140} defaultValue={values.earlyBirdPrize ?? ""} placeholder="Opcional" /></label>
        <label>Fecha límite para pagar<input name="earlyBirdDeadline" type="datetime-local" defaultValue={values.earlyBirdDeadline ? dateTimeInput(values.earlyBirdDeadline) : ""} /></label>
        <label>Categoría<select name="category" required defaultValue={values.category}>
          {!RAFFLE_CATEGORIES.some((category) => category === values.category) && <option value={values.category}>{values.category}</option>}
          {RAFFLE_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
        </select></label>
        <label className="editor-wide">Descripción<textarea name="description" maxLength={2000} rows={5} defaultValue={values.description} placeholder="Describe el premio, sus características y qué incluye." /><small>El borrador puede quedar vacío. Para publicar, escribe al menos 30 caracteres.</small></label>
        <div className="editor-wide"><RaffleImageField currentImage={values.image} currentGallery={values.gallery}
          allowUploads={process.env.NODE_ENV !== "production" || Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID)} /></div>
      </div>
    </section>

    <section className="editor-section">
      <div className="editor-section-heading"><span>2</span><div><h2>Boletos y precio</h2><p>Define el rango y el monto por boleto.</p></div></div>
      {values.allocationsExist && <p className="editor-notice">Esta rifa ya tiene apartados o boletos. El rango y el formato de los números están protegidos para no alterar boletos existentes.</p>}
      <div className="editor-fields three-columns">
        <label>Precio por boleto (MXN)<input name="price" type="number" min="0.01" max="99999999" step="0.01" required defaultValue={price} /></label>
        <label>Costo real del premio (MXN)<input name="prizeCost" type="number" min="0.01" max="99999999" step="0.01" defaultValue={prizeCost} placeholder="Captúralo para calcular utilidad" />
          <small>La utilidad estimada resta este costo a los pagos confirmados.</small>
        </label>
        <label>Número inicial<input name="startNumber" type="number" min="0" max="999999999" required defaultValue={values.startNumber} readOnly={values.allocationsExist} /></label>
        <label>Número final<input name="endNumber" type="number" min="1" max="999999999" required defaultValue={values.endNumber} readOnly={values.allocationsExist} /></label>
        <label>Dígitos para mostrar<input name="numberWidth" type="number" min="1" max="9" required defaultValue={values.numberWidth} readOnly={values.allocationsExist} /></label>
        <label>Máximo por comprador<input name="maxPerBuyer" type="number" min="1" max="500" required defaultValue={values.maxPerBuyer} /></label>
        <label>Tiempo de apartado (minutos)<input name="reserveMinutes" type="number" min="5" max="10080" required defaultValue={values.reserveMinutes} /></label>
        <label className="editor-wide">Paquetes de boletos<textarea name="ticketPackages" rows={4} required defaultValue={packagesText} /><small>Un paquete por renglón: boletos a pagar:boletos de regalo. Agrega :más elegido al paquete destacado. Ejemplo: 5:1:más elegido.</small></label>
      </div>
    </section>

    <section className="editor-section">
      <div className="editor-section-heading"><span>3</span><div><h2>Fechas y publicación</h2><p>Todos los horarios se capturan en hora de Ciudad de México.</p></div></div>
      <div className="editor-fields two-columns">
        <label>Inicio de venta<input name="salesStartAt" type="datetime-local" required defaultValue={dateTimeInput(values.salesStartAt)} />
          <small>Al elegir “Activa”, la venta inicia ahora. Si quieres que empiece en una fecha futura, elige “Programada” y aparecerá en “Próximas”.</small>
        </label>
        <label>Cierre de venta<input name="salesEndAt" type="datetime-local" required defaultValue={dateTimeInput(values.salesEndAt)} /></label>
        <label>Fecha del sorteo<input name="drawAt" type="datetime-local" required defaultValue={dateTimeInput(values.drawAt)} /></label>
        <label>Estado de publicación<select name="status" defaultValue={values.status}>
          <option value="DRAFT">Borrador (no visible)</option><option value="SCHEDULED">Programada</option>
          <option value="ACTIVE">Activa</option><option value="PAUSED">Pausada</option><option value="ENDED">Venta cerrada</option>
          {values.status === "COMPLETED" && <option value="COMPLETED">Finalizada</option>}
        </select></label>
        <label className="editor-wide">Enlace del sorteo en vivo de YouTube <span className="muted">(opcional)</span>
          <input name="liveUrl" type="url" inputMode="url" maxLength={1000} defaultValue={values.liveUrl ?? ""} placeholder="https://www.youtube.com/live/XXXXXXXXXXX" />
          <small>Al guardar el enlace, aparecerá en la sección pública “En vivo”. Pégalo aquí cuando ya tengas la transmisión programada y quítalo al terminar.</small>
        </label>
        <label className="featured-toggle"><input name="featured" type="checkbox" defaultChecked={values.featured} /> Usar como rifa principal de la portada (reemplaza a la actual)</label>
        <div className="editor-wide direct-sale-editor">
          <label className="featured-toggle"><input name="directSaleEnabled" type="checkbox" defaultChecked={values.directSaleEnabled} /> Mostrar opción “¿Te interesa comprarlo?”</label>
          <label>Precio de compra directa (MXN)<input name="directSalePrice" type="number" min="0.01" max="99999999" step="0.01" defaultValue={directSalePrice} placeholder="Ej. 25000.00" /></label>
          <small>La opción abre WhatsApp para pedir información; no cobra en línea. Si vas a vender el mismo premio, pausa la rifa y revisa los boletos ya pagados antes de concretar la venta.</small>
        </div>
      </div>
    </section>

    <div className="editor-submit"><button className="button button-dark" type="submit">{values.id ? "Guardar cambios" : "Crear rifa"}</button>
      <span>Los cambios aparecerán en el sitio al guardar.</span></div>
  </form>;
}
