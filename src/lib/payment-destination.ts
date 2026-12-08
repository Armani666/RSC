export type PaymentDestination = {
  bank: string;
  holder: string;
  accountNumber: string;
  clabe: string;
  notes: string;
  extra: string[];
};

const emptyDestination = (): PaymentDestination => ({ bank: "", holder: "", accountNumber: "", clabe: "", notes: "", extra: [] });

export function parsePaymentDestination(instructions: string | null | undefined): PaymentDestination {
  const destination = emptyDestination();
  const lines = (instructions ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  for (const line of lines) {
    const separator = line.indexOf(":");
    if (separator < 1) {
      destination.extra.push(line);
      continue;
    }
    const key = line.slice(0, separator).normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
    const value = line.slice(separator + 1).trim();
    if (key === "banco") destination.bank = value;
    else if (["titular", "titular de la cuenta", "nombre del titular"].includes(key)) destination.holder = value;
    else if (["numero de cuenta", "cuenta"].includes(key)) destination.accountNumber = value;
    else if (["clabe", "clabe interbancaria"].includes(key)) destination.clabe = value;
    else if (["notas", "indicaciones", "instrucciones"].includes(key)) destination.notes = value;
    else destination.extra.push(line);
  }
  return destination;
}

export function serializePaymentDestination(destination: Omit<PaymentDestination, "extra">) {
  return [
    `Banco: ${destination.bank}`,
    `Titular: ${destination.holder}`,
    destination.accountNumber ? `Número de cuenta: ${destination.accountNumber}` : "",
    destination.clabe ? `CLABE interbancaria: ${destination.clabe}` : "",
    destination.notes ? `Notas: ${destination.notes}` : "",
  ].filter(Boolean).join("\n");
}
