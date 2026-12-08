"use client";

import { useEffect, useState } from "react";

const units = [
  ["días", 86_400_000],
  ["hrs", 3_600_000],
  ["min", 60_000],
  ["seg", 1_000],
] as const;

export function DrawCountdown({ drawAt, label = "Próximo sorteo", finishedMessage = "El periodo de apartado terminó.", compact = false }: {
  drawAt: string;
  label?: string;
  finishedMessage?: string;
  compact?: boolean;
}) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const remaining = now === null ? null : Math.max(0, new Date(drawAt).getTime() - now);
  return <div className={"draw-countdown" + (compact ? " draw-countdown-compact" : "")} aria-label={label}>
    <span>{label}</span>
    {remaining === 0 ? <p>{finishedMessage}</p> : <div>{units.map(([unit, duration]) => <div className="countdown-unit" key={unit}>
      <strong>{remaining === null ? "--" : String(Math.floor(remaining / duration) % (unit === "días" ? Number.MAX_SAFE_INTEGER : unit === "hrs" ? 24 : 60)).padStart(2, "0")}</strong>
      <small>{unit}</small>
    </div>)}</div>
    }
  </div>;
}
