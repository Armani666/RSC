-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "RaffleStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'ENDED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('RESERVED', 'PAYMENT_PENDING', 'PAID', 'EXPIRED', 'CANCELLED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "NumberStatus" AS ENUM ('RESERVED', 'PAYMENT_PENDING', 'PAID', 'BLOCKED', 'EXPIRED', 'CANCELLED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REJECTED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('VALID', 'CANCELLED', 'REVOKED');

-- CreateEnum
CREATE TYPE "PaymentMethodType" AS ENUM ('TRANSFER', 'DEPOSIT', 'OXXO', 'INTERNATIONAL');

-- CreateTable
CREATE TABLE "Organization" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "identityVerifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "suspendedAt" TIMESTAMP(3),
    "demo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Raffle" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "prize" TEXT NOT NULL,
    "image" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "status" "RaffleStatus" NOT NULL DEFAULT 'DRAFT',
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "startNumber" INTEGER NOT NULL,
    "endNumber" INTEGER NOT NULL,
    "totalNumbers" INTEGER NOT NULL,
    "numberWidth" INTEGER NOT NULL,
    "priceCents" INTEGER NOT NULL,
    "maxPerBuyer" INTEGER NOT NULL,
    "reserveMinutes" INTEGER NOT NULL,
    "salesStartAt" TIMESTAMP(3) NOT NULL,
    "salesEndAt" TIMESTAMP(3) NOT NULL,
    "drawAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Raffle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentMethod" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "type" "PaymentMethodType" NOT NULL,
    "label" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "PaymentMethod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reservation" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "raffleId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "paymentMethodId" UUID NOT NULL,
    "paymentLabel" TEXT NOT NULL,
    "paymentInstructions" TEXT NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'RESERVED',
    "folio" TEXT NOT NULL,
    "idempotencyKey" UUID NOT NULL,
    "requestHash" TEXT NOT NULL,
    "accessHash" TEXT NOT NULL,
    "accessKeyId" TEXT NOT NULL,
    "unitPriceCents" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "totalCents" BIGINT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Reservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReservedNumber" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "raffleId" UUID NOT NULL,
    "reservationId" UUID,
    "number" INTEGER NOT NULL,
    "status" "NumberStatus" NOT NULL,

    CONSTRAINT "ReservedNumber_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "reservationId" UUID NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "amountCents" BIGINT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'MXN',
    "confirmedAt" TIMESTAMP(3),

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DigitalTicket" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "raffleId" UUID NOT NULL,
    "allocationId" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "folio" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL,
    "status" "TicketStatus" NOT NULL DEFAULT 'VALID',
    "version" INTEGER NOT NULL DEFAULT 1,
    "keyId" TEXT NOT NULL,
    "signature" TEXT NOT NULL,

    CONSTRAINT "DigitalTicket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VerificationToken" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "VerificationToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DrawRule" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "raffleId" UUID NOT NULL,
    "sourceLabel" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "digits" INTEGER NOT NULL,
    "fallback" TEXT NOT NULL,
    "lockedAt" TIMESTAMP(3) NOT NULL,
    "ruleHash" TEXT NOT NULL,

    CONSTRAINT "DrawRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DrawResult" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "ruleId" UUID NOT NULL,
    "rawValue" TEXT NOT NULL,
    "winningNumber" INTEGER NOT NULL,
    "winnerMask" TEXT,
    "observedAt" TIMESTAMP(3) NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "checkedAt" TIMESTAMP(3),
    "evidenceUrl" TEXT,
    "deliveryStatus" TEXT NOT NULL,
    "deliveredAt" TIMESTAMP(3),

    CONSTRAINT "DrawResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "ipHash" TEXT,
    "userAgent" TEXT,
    "previous" JSONB,
    "next" JSONB,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateLimitBucket" (
    "key" TEXT NOT NULL,
    "window" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("key","window")
);

-- CreateIndex
CREATE UNIQUE INDEX "Organization_slug_key" ON "Organization"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Raffle_slug_key" ON "Raffle"("slug");

-- CreateIndex
CREATE INDEX "Raffle_status_drawAt_idx" ON "Raffle"("status", "drawAt");

-- CreateIndex
CREATE UNIQUE INDEX "Raffle_organizationId_id_key" ON "Raffle"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_organizationId_id_key" ON "Customer"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_organizationId_phone_key" ON "Customer"("organizationId", "phone");

-- CreateIndex
CREATE INDEX "PaymentMethod_organizationId_active_idx" ON "PaymentMethod"("organizationId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentMethod_organizationId_id_key" ON "PaymentMethod"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Reservation_folio_key" ON "Reservation"("folio");

-- CreateIndex
CREATE UNIQUE INDEX "Reservation_accessHash_key" ON "Reservation"("accessHash");

-- CreateIndex
CREATE INDEX "Reservation_raffleId_customerId_status_idx" ON "Reservation"("raffleId", "customerId", "status");

-- CreateIndex
CREATE INDEX "Reservation_status_expiresAt_idx" ON "Reservation"("status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Reservation_organizationId_id_key" ON "Reservation"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Reservation_organizationId_raffleId_id_key" ON "Reservation"("organizationId", "raffleId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Reservation_raffleId_idempotencyKey_key" ON "Reservation"("raffleId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "ReservedNumber_raffleId_number_idx" ON "ReservedNumber"("raffleId", "number");

-- CreateIndex
CREATE INDEX "ReservedNumber_reservationId_idx" ON "ReservedNumber"("reservationId");

-- CreateIndex
CREATE UNIQUE INDEX "ReservedNumber_organizationId_raffleId_id_key" ON "ReservedNumber"("organizationId", "raffleId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_reservationId_key" ON "Payment"("reservationId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_organizationId_id_key" ON "Payment"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_organizationId_reservationId_key" ON "Payment"("organizationId", "reservationId");

-- CreateIndex
CREATE UNIQUE INDEX "DigitalTicket_allocationId_key" ON "DigitalTicket"("allocationId");

-- CreateIndex
CREATE UNIQUE INDEX "DigitalTicket_folio_key" ON "DigitalTicket"("folio");

-- CreateIndex
CREATE UNIQUE INDEX "DigitalTicket_organizationId_id_key" ON "DigitalTicket"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "DigitalTicket_organizationId_raffleId_allocationId_key" ON "DigitalTicket"("organizationId", "raffleId", "allocationId");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_tokenHash_key" ON "VerificationToken"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "DrawRule_raffleId_key" ON "DrawRule"("raffleId");

-- CreateIndex
CREATE UNIQUE INDEX "DrawRule_organizationId_id_key" ON "DrawRule"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "DrawRule_organizationId_raffleId_key" ON "DrawRule"("organizationId", "raffleId");

-- CreateIndex
CREATE UNIQUE INDEX "DrawResult_ruleId_key" ON "DrawResult"("ruleId");

-- CreateIndex
CREATE INDEX "DrawResult_publishedAt_idx" ON "DrawResult"("publishedAt");

-- CreateIndex
CREATE UNIQUE INDEX "DrawResult_organizationId_ruleId_key" ON "DrawResult"("organizationId", "ruleId");

-- CreateIndex
CREATE INDEX "AuditLog_organizationId_createdAt_idx" ON "AuditLog"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "RateLimitBucket_expiresAt_idx" ON "RateLimitBucket"("expiresAt");

-- AddForeignKey
ALTER TABLE "Raffle" ADD CONSTRAINT "Raffle_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentMethod" ADD CONSTRAINT "PaymentMethod_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_organizationId_raffleId_fkey" FOREIGN KEY ("organizationId", "raffleId") REFERENCES "Raffle"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_organizationId_customerId_fkey" FOREIGN KEY ("organizationId", "customerId") REFERENCES "Customer"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_organizationId_paymentMethodId_fkey" FOREIGN KEY ("organizationId", "paymentMethodId") REFERENCES "PaymentMethod"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReservedNumber" ADD CONSTRAINT "ReservedNumber_organizationId_raffleId_fkey" FOREIGN KEY ("organizationId", "raffleId") REFERENCES "Raffle"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReservedNumber" ADD CONSTRAINT "ReservedNumber_organizationId_raffleId_reservationId_fkey" FOREIGN KEY ("organizationId", "raffleId", "reservationId") REFERENCES "Reservation"("organizationId", "raffleId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_organizationId_reservationId_fkey" FOREIGN KEY ("organizationId", "reservationId") REFERENCES "Reservation"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DigitalTicket" ADD CONSTRAINT "DigitalTicket_organizationId_raffleId_fkey" FOREIGN KEY ("organizationId", "raffleId") REFERENCES "Raffle"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DigitalTicket" ADD CONSTRAINT "DigitalTicket_organizationId_raffleId_allocationId_fkey" FOREIGN KEY ("organizationId", "raffleId", "allocationId") REFERENCES "ReservedNumber"("organizationId", "raffleId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DigitalTicket" ADD CONSTRAINT "DigitalTicket_organizationId_paymentId_fkey" FOREIGN KEY ("organizationId", "paymentId") REFERENCES "Payment"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VerificationToken" ADD CONSTRAINT "VerificationToken_organizationId_ticketId_fkey" FOREIGN KEY ("organizationId", "ticketId") REFERENCES "DigitalTicket"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DrawRule" ADD CONSTRAINT "DrawRule_organizationId_raffleId_fkey" FOREIGN KEY ("organizationId", "raffleId") REFERENCES "Raffle"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DrawResult" ADD CONSTRAINT "DrawResult_organizationId_ruleId_fkey" FOREIGN KEY ("organizationId", "ruleId") REFERENCES "DrawRule"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- A number occupies a place only while its allocation is active.
CREATE UNIQUE INDEX "active_raffle_number"
ON "ReservedNumber" ("raffleId", "number")
WHERE "status" IN ('RESERVED', 'PAYMENT_PENDING', 'PAID', 'BLOCKED');

ALTER TABLE "Raffle"
  ADD CONSTRAINT "valid_raffle_range" CHECK (
    "startNumber" >= 0 AND "endNumber" <= 999999999
    AND "totalNumbers" BETWEEN 50 AND 1000000000
    AND "endNumber" - "startNumber" + 1 = "totalNumbers"
    AND "numberWidth" BETWEEN length("endNumber"::text) AND 9
  ),
  ADD CONSTRAINT "valid_raffle_purchase" CHECK (
    "priceCents" > 0 AND "maxPerBuyer" BETWEEN 1 AND 100
    AND "reserveMinutes" BETWEEN 5 AND 1440
    AND "salesStartAt" < "salesEndAt" AND "salesEndAt" <= "drawAt"
  );

ALTER TABLE "Reservation" ADD CONSTRAINT "valid_reservation_total" CHECK (
  "unitPriceCents" > 0 AND "quantity" BETWEEN 1 AND 100
  AND "totalCents" = "unitPriceCents"::bigint * "quantity"
  AND "expiresAt" > "createdAt"
);

ALTER TABLE "ReservedNumber" ADD CONSTRAINT "allocation_has_reservation" CHECK (
  "number" BETWEEN 0 AND 999999999 AND ("reservationId" IS NOT NULL OR "status" = 'BLOCKED')
);

ALTER TABLE "Payment" ADD CONSTRAINT "valid_payment" CHECK (
  "amountCents" > 0 AND "currency" = 'MXN' AND
  ("status" <> 'CONFIRMED' OR "confirmedAt" IS NOT NULL)
);

CREATE FUNCTION check_raffle_number() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "Raffle" WHERE "id" = NEW."raffleId"
    AND NEW."number" BETWEEN "startNumber" AND "endNumber") THEN
    RAISE EXCEPTION 'Number outside raffle range' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "check_raffle_number"
BEFORE INSERT OR UPDATE OF "number", "raffleId" ON "ReservedNumber"
FOR EACH ROW EXECUTE FUNCTION check_raffle_number();

CREATE FUNCTION reject_immutable_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Record is immutable' USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER "immutable_audit"
BEFORE UPDATE OR DELETE OR TRUNCATE ON "AuditLog"
FOR EACH STATEMENT EXECUTE FUNCTION reject_immutable_change();

CREATE TRIGGER "immutable_draw_rule"
BEFORE UPDATE OR DELETE OR TRUNCATE ON "DrawRule"
FOR EACH STATEMENT EXECUTE FUNCTION reject_immutable_change();
