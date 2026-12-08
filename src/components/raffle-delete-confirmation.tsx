"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2, X } from "lucide-react";

export function RaffleDeleteConfirmation({
  action,
  raffleId,
  raffleName,
  hasRule,
}: {
  action: (formData: FormData) => void | Promise<void>;
  raffleId: string;
  raffleName: string;
  hasRule: boolean;
}) {
  const [open, setOpen] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const dialogId = `delete-raffle-${raffleId}`;

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  return <>
    <div className="raffle-delete-form">
      <button className="text-link danger-link" type="button" onClick={() => setOpen(true)}>
        <Trash2 size={15} aria-hidden="true" />Eliminar
      </button>
    </div>
    {open && <div className="delete-confirm-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) setOpen(false);
    }}>
      <section className="delete-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby={`${dialogId}-title`} aria-describedby={`${dialogId}-description`}>
        <button className="delete-confirm-close" type="button" aria-label="Cerrar" onClick={() => setOpen(false)}><X size={19} /></button>
        <span className="delete-confirm-icon"><Trash2 size={22} aria-hidden="true" /></span>
        <p className="eyebrow">ELIMINAR RIFA</p>
        <h2 id={`${dialogId}-title`}>¿Eliminar “{raffleName}”?</h2>
        <p id={`${dialogId}-description`}>
          {hasRule
            ? "La regla registrada se borrará junto con la rifa. Solo puedes eliminar rifas sin apartados, boletos ni resultado publicado."
            : "Solo puedes eliminar rifas sin apartados, boletos ni resultado publicado."}
          {" Esta acción no se puede deshacer."}
        </p>
        <form action={action} className="delete-confirm-actions">
          <input type="hidden" name="raffleId" value={raffleId} />
          <button ref={cancelRef} className="button button-outline" type="button" onClick={() => setOpen(false)}>Conservar rifa</button>
          <button className="button button-danger" type="submit">Eliminar rifa</button>
        </form>
      </section>
    </div>}
  </>;
}
