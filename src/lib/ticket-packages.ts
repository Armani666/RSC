export type TicketPackage = { quantity: number; gift: number; featured: boolean };
export const defaultTicketPackages: TicketPackage[] = [
  { quantity: 1, gift: 0, featured: false }, { quantity: 3, gift: 0, featured: false },
  { quantity: 5, gift: 0, featured: true }, { quantity: 10, gift: 0, featured: false },
];

export function parseTicketPackages(value: unknown): TicketPackage[] {
  if (!Array.isArray(value)) return defaultTicketPackages;
  const packages = value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    if (!Number.isSafeInteger(row.quantity) || Number(row.quantity) < 1 || Number(row.quantity) > 500 ||
      !Number.isSafeInteger(row.gift) || Number(row.gift) < 0 || Number(row.gift) > 100 || typeof row.featured !== "boolean") return [];
    return [{ quantity: Number(row.quantity), gift: Number(row.gift), featured: row.featured }];
  });
  return packages.length ? packages.slice(0, 8) : defaultTicketPackages;
}

export function parsePackageLines(value: string): TicketPackage[] {
  const rows = value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const [quantity, gift = "0", featured = ""] = line.split(":").map((part) => part.trim());
    return { quantity: Number(quantity), gift: Number(gift), featured: featured.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() === "mas elegido" };
  });
  if (!rows.length || rows.length > 8 || rows.some((row) => !Number.isSafeInteger(row.quantity) || row.quantity < 1 || row.quantity > 500 ||
    !Number.isSafeInteger(row.gift) || row.gift < 0 || row.gift > 100)) {
    throw new Error("Configura de 1 a 8 paquetes válidos: cantidad:regalo y, opcionalmente, :más elegido.");
  }
  if (rows.filter(({ featured }) => featured).length > 1) throw new Error("Marca solo un paquete como Más elegido.");
  if (new Set(rows.map(({ quantity, gift }) => `${quantity}:${gift}`)).size !== rows.length) throw new Error("Quita los paquetes repetidos.");
  return rows;
}

export function packagePriceCents(priceCents: number, quantity: number) {
  if (!Number.isSafeInteger(priceCents) || priceCents < 0 || !Number.isSafeInteger(quantity) || quantity < 1) throw new Error("Paquete inválido.");
  return priceCents * quantity;
}

export function validatePackagePurchase(input: { assignedQuantity: number; paidQuantity: number; previousQuantity: number; maxPerBuyer: number }) {
  const { assignedQuantity, paidQuantity, previousQuantity, maxPerBuyer } = input;
  if (![assignedQuantity, paidQuantity, previousQuantity, maxPerBuyer].every(Number.isSafeInteger) ||
    assignedQuantity < 1 || paidQuantity < 1 || paidQuantity > assignedQuantity) return "Los boletos cobrados y de regalo no son válidos.";
  if (previousQuantity + assignedQuantity > maxPerBuyer) return `Puedes elegir hasta ${maxPerBuyer} boletos en esta rifa.`;
  return null;
}

export function parseAdditionalPrizeLines(value: string) {
  const lines = value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length > 10) throw new Error("Agrega hasta 10 premios adicionales.");
  const prizes = lines.map((line) => {
    const [name, rule, ...extra] = line.split("|").map((part) => part.trim());
    if (!name || !rule || extra.length || name.length > 140 || rule.length > 300) throw new Error("Cada premio adicional debe incluir nombre y regla, separados con |.");
    return { name, rule };
  });
  return prizes;
}
