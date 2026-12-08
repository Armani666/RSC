const pesos = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

export const integer = new Intl.NumberFormat("es-MX");

export function money(cents: number | string | bigint) {
  const value = BigInt(cents);
  const negative = value < 0n;
  const amount = negative ? -value : value;
  const whole = amount / 100n;
  const remainder = amount % 100n;
  return (negative ? "-" : "") + pesos.format(whole) + (remainder ? "." + remainder.toString().padStart(2, "0") : "");
}

export function numberLabel(value: number, width: number) {
  return String(value).padStart(width, "0");
}

export function dateLabel(value: Date | string, withTime = false) {
  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "medium",
    ...(withTime ? { timeStyle: "short" } : {}),
    timeZone: "America/Mexico_City",
  }).format(new Date(value));
}
