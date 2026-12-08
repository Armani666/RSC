ALTER TABLE "Raffle"
  ADD COLUMN "additionalPrizes" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN "earlyBirdPrize" TEXT,
  ADD COLUMN "earlyBirdDeadline" TIMESTAMP(3),
  ADD COLUMN "ticketPackages" JSONB NOT NULL DEFAULT '[{"quantity":1,"gift":0,"featured":false},{"quantity":3,"gift":0,"featured":false},{"quantity":5,"gift":0,"featured":true},{"quantity":10,"gift":0,"featured":false}]'::jsonb;

ALTER TABLE "Reservation" ADD COLUMN "paidQuantity" INTEGER NOT NULL DEFAULT 1;
UPDATE "Reservation" SET "paidQuantity" = "quantity";

ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_paidQuantity_check"
  CHECK ("paidQuantity" > 0 AND "paidQuantity" <= "quantity");

ALTER TABLE "Customer" ADD COLUMN "city" VARCHAR(80);
