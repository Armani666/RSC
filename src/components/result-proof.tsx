import { BadgeCheck, BookOpenCheck, Landmark, Ticket } from "lucide-react";
import { dateLabel, numberLabel } from "@/lib/format";
import { splitDrawValueForRule } from "@/lib/result-proof";

export function ResultProof({
  sourceLabel,
  method,
  digits,
  registeredAt,
  rawValue,
  winningNumber,
  numberWidth,
  winnerLabel,
  evidenceUrl,
  evidenceName,
}: {
  sourceLabel: string;
  method: string;
  digits: number;
  registeredAt: Date;
  rawValue: string;
  winningNumber: number;
  numberWidth: number;
  winnerLabel: string | null;
  evidenceUrl: string | null;
  evidenceName: string | null;
}) {
  const splitValue = splitDrawValueForRule(rawValue, digits, winningNumber);

  return <section id="comprobacion-resultado" className="result-proof" aria-labelledby="result-proof-title">
    <header className="result-proof-heading">
      <p className="eyebrow">RESULTADO EXPLICADO</p>
      <h2 id="result-proof-title">Comprueba el resultado tú mismo</h2>
      <p>Revisa el número oficial, la regla publicada y el boleto ganador.</p>
    </header>
    <ol className="result-proof-steps">
      <li className="result-proof-step">
        <span className="result-proof-icon"><Landmark size={21} aria-hidden="true" /></span>
        <p className="result-proof-step-label">Paso 1</p>
        <h3>Número publicado por {sourceLabel}</h3>
        {splitValue
          ? <p className="result-proof-draw-number" aria-label={`Número oficial ${rawValue}; los últimos ${digits} dígitos se usan para la regla`}>
            {splitValue.prefix && <span>{splitValue.prefix}</span>}<mark>{splitValue.suffix}</mark>
          </p>
          : <p className="result-proof-number-invalid">{rawValue}</p>}
        {evidenceUrl && evidenceName && <a className="text-link result-proof-source" href={evidenceUrl} target="_blank" rel="noreferrer">
          <BadgeCheck size={16} aria-hidden="true" />Consultar la fuente en {evidenceName}
        </a>}
      </li>
      <li className="result-proof-step">
        <span className="result-proof-icon"><BookOpenCheck size={21} aria-hidden="true" /></span>
        <p className="result-proof-step-label">Paso 2</p>
        <h3>Regla de esta rifa</h3>
        <p className="result-proof-rule">{method}</p>
        <p className="result-proof-note">Se registró el {dateLabel(registeredAt, true)}, antes de abrir la venta.</p>
      </li>
      <li className="result-proof-step">
        <span className="result-proof-icon"><Ticket size={21} aria-hidden="true" /></span>
        <p className="result-proof-step-label">Paso 3</p>
        <h3>Boleto ganador</h3>
        <p className="result-proof-winner">#{numberLabel(winningNumber, numberWidth)}</p>
        {winnerLabel && <p className="result-proof-winner-name">Ganador: {winnerLabel}</p>}
        {splitValue && <p className={splitValue.matches ? "result-proof-match" : "result-proof-mismatch"}>
          {splitValue.matches
            ? `Los últimos ${digits} dígitos coinciden con el boleto ganador.`
            : "El número guardado no coincide con los dígitos de la regla."}
        </p>}
      </li>
    </ol>
  </section>;
}
