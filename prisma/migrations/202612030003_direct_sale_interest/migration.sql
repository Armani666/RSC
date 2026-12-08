ALTER TABLE "Raffle"
ADD COLUMN "directSaleEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "directSalePriceCents" INTEGER;
