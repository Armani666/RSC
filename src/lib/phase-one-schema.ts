import { db } from "@/lib/db";

export async function phaseOneColumns() {
  const rows = await db.$queryRaw<{ table_name: string; column_name: string }[]>`
    SELECT table_name, column_name FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND ((table_name = 'Raffle' AND column_name IN ('ticketPackages', 'additionalPrizes', 'earlyBirdPrize', 'earlyBirdDeadline'))
        OR (table_name = 'Reservation' AND column_name = 'paidQuantity')
        OR (table_name = 'Customer' AND column_name = 'city'))
  `;
  const columns = new Set(rows.map(({ table_name, column_name }) => `${table_name}.${column_name}`));
  return {
    raffleSettings: ["ticketPackages", "additionalPrizes", "earlyBirdPrize", "earlyBirdDeadline"]
      .every((column) => columns.has(`Raffle.${column}`)),
    paidQuantity: columns.has("Reservation.paidQuantity"),
    customerCity: columns.has("Customer.city"),
  };
}
