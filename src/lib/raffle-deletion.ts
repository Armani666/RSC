export type RaffleDeletionBlockReason = "FEATURED" | "MOVEMENTS" | "RESULT";

export function raffleDeletionBlockReason(input: {
  featured: boolean;
  reservations: number;
  numbers: number;
  tickets: number;
  hasResult: boolean;
}): RaffleDeletionBlockReason | null {
  if (input.featured) return "FEATURED";
  if (input.reservations > 0 || input.numbers > 0 || input.tickets > 0) return "MOVEMENTS";
  if (input.hasResult) return "RESULT";
  return null;
}
