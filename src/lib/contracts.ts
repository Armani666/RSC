import { z } from "zod";

export const maxSelection = 100;
export const pageSize = 60;
export const slugContract = z.string().min(1).max(90).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const idempotencyContract = z.uuid();
export const numberInput = z.number().int().min(0).max(999_999_999);

const phone = z.string().trim().max(30).regex(/^\+?[0-9()[\] .-]+$/)
  .transform((value) => {
    const digits = value.replace(/\D/g, "");
    return value.startsWith("+") ? "+" + digits : digits.length === 10 ? "+52" + digits : "+" + digits;
  })
  .refine((value) => /^\+[1-9]\d{7,14}$/.test(value));

export const reserveContract = z.strictObject({
  numbers: z.array(numberInput).min(1).max(maxSelection)
    .refine((numbers) => new Set(numbers).size === numbers.length)
    .transform((numbers) => [...numbers].sort((a, b) => a - b)),
  paidQuantity: z.number().int().min(1).max(maxSelection).optional(),
  name: z.string().trim().min(5).max(100).refine((name) => name.split(/\s+/).length >= 2, "Escribe tu nombre y al menos un apellido."),
  phone,
  city: z.string().trim().max(80).optional(),
  email: z.union([z.email().max(180), z.literal("")]).optional(),
  note: z.string().trim().max(500).optional(),
  methodId: z.uuid(),
});

export type ReserveInput = z.output<typeof reserveContract>;
