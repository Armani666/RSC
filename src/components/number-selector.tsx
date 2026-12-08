"use client";

import { ChevronLeft, ChevronRight, Dice5, Grid3x3, Search, Ticket, Volume2, VolumeX, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useRef, useState } from "react";
import { pageSize } from "@/lib/contracts";
import { integer, money, numberLabel } from "@/lib/format";
import { playCashRegisterSound } from "@/lib/selection-sound";
import type { TicketPackage } from "@/lib/ticket-packages";

type Slot = { number: number; status: "disponible" | "apartado" | "unavailable" | string };
type NumberPage = { from: number; to: number; numbers: Slot[] };
type Props = {
  slug: string;
  start: number;
  end: number;
  width: number;
  priceCents: number;
  max: number;
  reserveMinutes: number;
  methods: { id: string; label: string }[];
  initial: NumberPage | null;
  demo: boolean;
  ticketPackages: TicketPackage[];
};

async function jsonRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...options, cache: "no-store" });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message ?? "Intenta de nuevo en un momento.");
  return result as T;
}

const tabs = [
  ["grid", "Cuadrícula", Grid3x3],
  ["search", "Buscar número", Search],
  ["random", "Al azar", Dice5],
] as const;

export function NumberSelector({ slug, start, end, width, priceCents, max, reserveMinutes, methods, initial, demo, ticketPackages }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<(typeof tabs)[number][0]>(end - start > 100_000 ? "search" : "grid");
  const [page, setPage] = useState(initial);
  const [found, setFound] = useState<Slot | null>(null);
  const [suggestions, setSuggestions] = useState<Slot[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [paidQuantity, setPaidQuantity] = useState(0);
  const [range, setRange] = useState("");
  const [message, setMessage] = useState("");
  const [checkoutError, setCheckoutError] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [randomNumbers, setRandomNumbers] = useState<number[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [busy, setBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const randomDialog = useRef<HTMLDialogElement>(null);
  const attempt = useRef<{ payload: string; key: string } | null>(null);
  const base = "/api/rifas/" + slug;
  const total = BigInt(priceCents) * BigInt(paidQuantity);

  function toggle(number: number) {
    if (selected.includes(number)) {
      setSelected(selected.filter((value) => value !== number));
      setPaidQuantity(Math.min(paidQuantity, selected.length - 1));
      setMessage("");
    } else if (selected.length >= max) {
      setMessage(`Puedes elegir hasta ${max} boletos en esta rifa.`);
    } else {
      setSelected([...selected, number].sort((a, b) => a - b));
      setPaidQuantity(selected.length + 1);
      if (soundEnabled) playCashRegisterSound();
      setMessage("");
    }
  }

  async function load(from: number, exact = false) {
    setMessage("");
    setBusy(true);
    if (exact) setFound(null);
    try {
      const data = await jsonRequest<NumberPage>(
        base + "/numeros?desde=" + from + (exact ? "&exacto=1" : ""),
      );
      if (exact) setFound(data.numbers[0] ?? null);
      else setPage(data);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Ocurrió un error.");
    } finally {
      setBusy(false);
    }
  }

  async function searchLucky(raw: string) {
    const value = raw.trim();
    let target: number;
    const date = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
    const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (date || isoDate) {
      const day = date ? Number(date[1]) : Number(isoDate![3]);
      const month = date ? Number(date[2]) : Number(isoDate![2]);
      const year = date ? Number(date[3]) : Number(isoDate![1]);
      const parsed = new Date(year, month - 1, day);
      if (parsed.getFullYear() !== year || parsed.getMonth() !== month - 1 || parsed.getDate() !== day) {
        setMessage("Escribe una fecha válida, por ejemplo 14/08/1990."); return;
      }
      target = Number(`${String(day).padStart(2, "0")}${String(month).padStart(2, "0")}${year}`.slice(-width));
    } else if (/^\d{1,9}$/.test(value)) target = Number(value);
    else { setMessage("Escribe un número o una fecha como 14/08/1990."); return; }
    if (target < start || target > end) target = start + ((target - start) % (end - start + 1) + (end - start + 1)) % (end - start + 1);
    setBusy(true); setMessage(""); setSuggestions([]); setFound(null);
    try {
      const center = await jsonRequest<NumberPage>(base + "/numeros?desde=" + target + "&exacto=1");
      const match = center.numbers[0] ?? null;
      setFound(match);
      if (!match || match.status !== "disponible") {
        const probes = Array.from({ length: Math.min(20, end - start) }, (_, index) => index + 1)
          .flatMap((distance) => [target - distance, target + distance]).filter((number) => number >= start && number <= end);
        const nearby = await Promise.all(probes.map(async (number) => {
          try { return (await jsonRequest<NumberPage>(base + "/numeros?desde=" + number + "&exacto=1")).numbers[0]; }
          catch { return undefined; }
        }));
        setSuggestions(nearby.filter((slot): slot is Slot => Boolean(slot && slot.status === "disponible"))
          .sort((a, b) => Math.abs(a.number - target) - Math.abs(b.number - target)).slice(0, 5));
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Ocurrió un error."); }
    finally { setBusy(false); }
  }

  async function randomize(requestedQuantity = quantity, payQuantity = requestedQuantity, replace = false) {
    setBusy(true);
    setMessage("");
    const current = replace ? [] : selected;
    const currentPaid = replace ? 0 : paidQuantity;
    const remaining = max - current.length;
    try {
      const requested = Math.max(1, Math.min(requestedQuantity, remaining));
      const { numbers } = await jsonRequest<{ numbers: number[] }>(
        base + "/azar?" + new URLSearchParams({ cantidad: String(requested), excluir: current.join(",") }),
      );
      setSelected([...current, ...numbers].sort((a, b) => a - b));
      setPaidQuantity(Math.min(max, currentPaid + Math.min(payQuantity, numbers.length)));
      if (numbers.length) {
        setRandomNumbers(numbers);
        randomDialog.current?.showModal();
        if (soundEnabled) playCashRegisterSound();
      }
      setMessage(numbers.length ? `${numbers.length} ${numbers.length === 1 ? "número agregado" : "números agregados"} a tu selección.`
        : "Por ahora no encontramos números disponibles.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Ocurrió un error.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setCheckoutError("");
    const form = new FormData(event.currentTarget);
    const payload = JSON.stringify({
      numbers: selected, paidQuantity, name: form.get("name"), phone: form.get("phone"), city: form.get("city"), email: form.get("email"), note: form.get("note"),
      methodId: form.get("methodId"),
    });
    if (attempt.current?.payload !== payload) attempt.current = { payload, key: window.crypto.randomUUID() };
    try {
      const receipt = await jsonRequest<{ accessToken: string }>(base + "/apartados", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": attempt.current.key },
        body: payload,
      });
      router.push("/apartados/" + receipt.accessToken);
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : "No pudimos apartar tus números.");
      setSubmitting(false);
    }
  }

  return <section className="number-panel" id="numeros" aria-label="Selector de números">
    <div className="selector-head">
      <div><h2>Elige tus números</h2><p>Hasta {max} boletos por participante</p></div>
      <button type="button" className="selector-icon sound-toggle" aria-label={soundEnabled ? "Silenciar sonido de selección" : "Activar sonido de selección"}
        aria-pressed={soundEnabled} title={soundEnabled ? "Silenciar sonido" : "Activar sonido"} onClick={() => setSoundEnabled(!soundEnabled)}>
        {soundEnabled ? <Volume2 size={23} aria-hidden="true" /> : <VolumeX size={23} aria-hidden="true" />}
      </button>
    </div>
    <div className="ticket-package-list" aria-label="Paquetes de boletos">
      <h3>Elige un paquete</h3>
      <div>{ticketPackages.map((item) => {
        const assign = item.quantity + item.gift;
        const price = BigInt(priceCents) * BigInt(item.quantity);
        return <button key={`${item.quantity}-${item.gift}`} type="button" disabled={busy || assign > max}
          className={"ticket-package" + (item.featured ? " featured" : "")} onClick={() => {
            setQuantity(assign); void randomize(assign, item.quantity, true);
          }}>
          {item.featured && <span>Más elegido</span>}<strong>{assign} boletos</strong>
          {item.gift > 0 && <small>{item.quantity} pagados + {item.gift} de regalo</small>}
          <b>{money(price)} MXN</b>
        </button>;
      })}</div>
      <p>Después puedes cambiar tus números o elegirlos en la cuadrícula.</p>
    </div>
    <div className="mode-tabs" aria-label="Modo de selección">
      {tabs.map(([value, label, Icon]) => <button key={value} disabled={busy} type="button"
        aria-pressed={tab === value} onClick={() => { setTab(value); setMessage(""); if (value === "grid" && !page) void load(start); }}>
        <Icon size={17} aria-hidden="true" />{label}
      </button>)}
    </div>
    <div className="mode-content" aria-busy={busy}>
      {tab === "grid" && <>
        <form className="range-form" onSubmit={(event) => { event.preventDefault(); void load(Number(range)); }}>
          <label htmlFor="range">Saltar a un número</label>
          <div className="input-inline">
            <input id="range" inputMode="numeric" pattern="[0-9]{1,9}" value={range}
              onChange={(event) => setRange(event.target.value)} placeholder={numberLabel(start, width)} required />
            <button type="submit" className="button button-outline" disabled={busy}>Ir</button>
          </div>
        </form>
        <div className="legend">
          <span><i className="legend-free" />Disponible</span>
          <span><i className="legend-held" />Apartado</span>
          <span><i className="legend-unavailable" />No disponible</span>
          <span><i className="legend-selected" />Tu selección</span>
        </div>
        {page && <>
          <div className="number-grid">
            {page.numbers.map(({ number, status }) => {
              const chosen = selected.includes(number);
              const visual = chosen ? "selected" : status === "disponible" ? "free" : status === "apartado" ? "held" : "unavailable";
              return <button key={number} className={"number-cell " + visual} type="button"
                disabled={busy || (status !== "disponible" && !chosen)} aria-pressed={chosen}
                aria-label={numberLabel(number, width) + ", " + (chosen ? "seleccionado" : status)}
                onClick={() => toggle(number)}>{numberLabel(number, width)}</button>;
            })}
          </div>
          <div className="number-pager">
            <button type="button" className="icon-button" aria-label="Rango anterior" disabled={busy || page.from <= start}
              onClick={() => void load(Math.max(start, page.from - pageSize))}><ChevronLeft aria-hidden="true" size={20} /></button>
            <span>{numberLabel(page.from, width)} – {numberLabel(page.to, width)}</span>
            <button type="button" className="icon-button" aria-label="Rango siguiente" disabled={busy || page.to >= end}
              onClick={() => void load(page.to + 1)}><ChevronRight aria-hidden="true" size={20} /></button>
          </div>
        </>}
      </>}
      {tab === "search" && <>
        <form className="search-number" onSubmit={(event) => {
          event.preventDefault();
          void searchLucky(String(new FormData(event.currentTarget).get("number") ?? ""));
        }}>
          <label htmlFor="find-number">Busca un número o tu fecha de cumpleaños</label>
          <div className="input-inline">
            <input id="find-number" name="number" inputMode="text" placeholder={`${numberLabel(start, width)} o 14/08/1990`} required />
            <button type="submit" className="button button-dark" disabled={busy}><Search size={18} aria-hidden="true" />Buscar</button>
          </div>
          <p>Del {numberLabel(start, width)} al {numberLabel(end, width)} · {integer.format(end - start + 1)} números</p>
        </form>
        {found && <div className="found-number">
          <div><strong>#{numberLabel(found.number, width)}</strong><span>
            {selected.includes(found.number) ? "En tu selección" : found.status === "disponible" ? "Disponible" : "No disponible"}
          </span></div>
          <button type="button" className="button button-outline" disabled={found.status !== "disponible" && !selected.includes(found.number)}
            onClick={() => toggle(found.number)}>{selected.includes(found.number) ? "Quitar" : "Seleccionar"}</button>
        </div>}
        {suggestions.length > 0 && <div className="lucky-suggestions"><p>Ese número no está libre. Prueba con uno cercano:</p>
          {suggestions.map((slot) => <button key={slot.number} type="button" className="button button-outline" onClick={() => toggle(slot.number)}>#{numberLabel(slot.number, width)}</button>)}
        </div>}
      </>}
      {tab === "random" && <div className="random-mode">
        <h3>¿Cuántos números quieres agregar?</h3>
        <label className="quantity-input" htmlFor="random-quantity">Elige la cantidad
          <input id="random-quantity" type="number" inputMode="numeric" min={1} max={Math.max(1, max - selected.length)}
            value={Math.min(quantity, Math.max(1, max - selected.length))}
            onChange={(event) => setQuantity(Math.max(1, Math.min(Number(event.target.value) || 1, Math.max(1, max - selected.length))))}
            disabled={selected.length >= max} />
        </label>
        <p className="muted">Puedes agregar hasta {Math.max(0, max - selected.length)} más; el total se calcula automáticamente.</p>
        <button type="button" className="button button-dark" disabled={busy || selected.length === max} onClick={() => void randomize()}>
          <Dice5 size={19} aria-hidden="true" /> Elegir al azar
        </button>
      </div>}
      <p className="selector-message" role="status">{busy ? "Consultando disponibilidad…" : message}</p>
    </div>
    {selected.length > 0 && <div className="selected-numbers" aria-label="Números seleccionados">
      {selected.map((number) => <button key={number} type="button" onClick={() => toggle(number)} aria-label={"Quitar " + numberLabel(number, width)}>
        {numberLabel(number, width)} <X size={14} aria-hidden="true" />
      </button>)}
    </div>}
    <div className="purchase-bar">
      <div aria-live="polite">
        <span>{selected.length} {selected.length === 1 ? "boleto" : "boletos"}</span>
        <strong>{money(total)} <small>MXN</small></strong>
      </div>
      <button type="button" className="button button-lime" disabled={!selected.length || !methods.length}
        onClick={() => { setCheckoutError(""); dialog.current?.showModal(); }}>Continuar</button>
    </div>
    <dialog ref={randomDialog} className="checkout random-result-dialog" aria-labelledby="random-result-title">
      <div className="checkout-head">
        <h2 id="random-result-title">Tus boletos al azar</h2>
        <button className="icon-button" type="button" aria-label="Cerrar" onClick={() => randomDialog.current?.close()}><X size={22} aria-hidden="true" /></button>
      </div>
      <p className="random-result-count">Agregamos {randomNumbers.length} {randomNumbers.length === 1 ? "boleto" : "boletos"}. Esta es tu selección completa:</p>
      <div className="random-result-numbers" aria-label="Boletos seleccionados">
        {selected.map((number) => <span key={number}>{numberLabel(number, width)}</span>)}
      </div>
      <div className="random-result-total"><span>{selected.length === paidQuantity ? `${paidQuantity} boletos` : `${paidQuantity} pagados · ${selected.length - paidQuantity} de regalo`}</span><strong>{money(total)} MXN</strong></div>
      <div className="random-result-actions">
        <button type="button" className="button button-outline" onClick={() => randomDialog.current?.close()}>Seguir eligiendo</button>
        <button type="button" className="button button-dark" disabled={!methods.length}
          onClick={() => { randomDialog.current?.close(); setCheckoutError(""); dialog.current?.showModal(); }}>Continuar al apartado</button>
      </div>
    </dialog>
    <dialog ref={dialog} className="checkout" onCancel={(event) => { if (submitting) event.preventDefault(); }} aria-labelledby="checkout-title">
      <div className="checkout-head">
        <h2 id="checkout-title">Completa tu apartado</h2>
        <button className="icon-button" type="button" aria-label="Cerrar" disabled={submitting} onClick={() => dialog.current?.close()}><X size={22} aria-hidden="true" /></button>
      </div>
      <div className="checkout-summary">
        <span>{selected.length === paidQuantity ? `${paidQuantity} boletos` : `${paidQuantity} pagados · ${selected.length - paidQuantity} de regalo`}</span><strong>{money(total)} MXN</strong>
        <span>Vigencia de hasta {reserveMinutes} minutos</span>
      </div>
      {demo && <p className="muted">Modo demostración. Usa datos ficticios.</p>}
      <form onSubmit={(event) => void submit(event)}>
        <label>Nombre y apellido(s)<input name="name" autoComplete={demo ? "off" : "name"} minLength={5} maxLength={100} required /></label>
        <label>WhatsApp<input name="phone" autoComplete={demo ? "off" : "tel"} type="tel" placeholder="55 1234 5678" maxLength={30} required /></label>
        <label>Ciudad <span className="muted">(opcional, se muestra junto a tu nombre abreviado en la actividad)</span><input name="city" maxLength={80} autoComplete="address-level2" /></label>
        <label>Correo <span className="muted">(opcional)</span><input name="email" autoComplete={demo ? "off" : "email"} type="email" maxLength={180} /></label>
        <label>Comentario para el organizador <span className="muted">(opcional)</span><textarea name="note" rows={3} maxLength={500} placeholder="Agrega una nota sobre tu apartado o pago." /></label>
        <label>Método de depósito<select name="methodId" required>
          {methods.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select></label>
        {checkoutError && <p className="form-error" role="alert">{checkoutError}</p>}
        <button type="submit" className="button button-dark" disabled={submitting}>
          <Ticket size={19} aria-hidden="true" />{submitting ? "Apartando…" : "Apartar números"}
        </button>
      </form>
    </dialog>
  </section>;
}
