-- Razorpay payments: payment sessions, webhook event log, refund tracking, pending-order expiry.
--
-- SAFETY
--   * Additive only: no table, column or row is dropped or rewritten. The one exception is the
--     "Refund_requesterId_fkey" foreign key, which is dropped and re-created so requesterId may be NULL
--     (system-initiated refunds have no staff requester).
--   * One data statement: older duplicate PENDING_PAYMENT orders of the same customer (unpaid, nothing in
--     production) are set to CANCELLED so the one-pending-order-per-user index can be created. Orders are kept.
--   * Constraints that could conflict with legacy rows are added NOT VALID and then validated only when no
--     row violates them; otherwise they stay enforced for new rows and a NOTICE says what to review.
--   * Existing databases created with `prisma db push` must first run:
--       prisma migrate resolve --applied 20261020000000_baseline
--     (see docs/payments-razorpay.md). Never run `prisma db push` against this database again.

-- DropForeignKey
ALTER TABLE "Refund" DROP CONSTRAINT "Refund_requesterId_fkey";

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "cancelReason" TEXT,
ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "cartFingerprint" TEXT,
ADD COLUMN     "expiresAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "capturedAt" TIMESTAMP(3),
ADD COLUMN     "failureCode" TEXT,
ADD COLUMN     "failureReason" TEXT,
ADD COLUMN     "livemode" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "method" TEXT,
ADD COLUMN     "providerOrderId" TEXT,
ADD COLUMN     "providerPaymentId" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Refund" ADD COLUMN     "failureReason" TEXT,
ADD COLUMN     "idempotencyKey" TEXT,
ADD COLUMN     "paymentId" TEXT,
ADD COLUMN     "provider" TEXT,
ADD COLUMN     "providerRefundId" TEXT,
ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'admin',
ALTER COLUMN "requesterId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "PaymentWebhookEvent" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "providerOrderId" TEXT,
    "providerPaymentId" TEXT,
    "providerRefundId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'received',
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "error" TEXT,
    "summary" JSONB,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "PaymentWebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PaymentWebhookEvent_status_receivedAt_idx" ON "PaymentWebhookEvent"("status", "receivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentWebhookEvent_provider_eventId_key" ON "PaymentWebhookEvent"("provider", "eventId");

-- CreateIndex
CREATE INDEX "Order_status_expiresAt_idx" ON "Order"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_provider_providerOrderId_key" ON "Payment"("provider", "providerOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_provider_providerPaymentId_key" ON "Payment"("provider", "providerPaymentId");

-- CreateIndex
CREATE UNIQUE INDEX "Refund_providerRefundId_key" ON "Refund"("providerRefundId");

-- CreateIndex
CREATE UNIQUE INDEX "Refund_idempotencyKey_key" ON "Refund"("idempotencyKey");

-- CreateIndex
CREATE INDEX "Refund_paymentId_idx" ON "Refund"("paymentId");

-- CreateIndex
CREATE INDEX "Refund_status_createdAt_idx" ON "Refund"("status", "createdAt");

-- AddForeignKey (legacy rows may reference deleted orders: enforce for new rows, validate only if clean)
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE NOT VALID;

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "Refund" r LEFT JOIN "Order" o ON o."id" = r."orderId" WHERE o."id" IS NULL) THEN
    ALTER TABLE "Refund" VALIDATE CONSTRAINT "Refund_orderId_fkey";
  ELSE
    RAISE NOTICE 'Refund rows exist whose order no longer exists. "Refund_orderId_fkey" is enforced for new rows but left NOT VALID; review those rows, then run: ALTER TABLE "Refund" VALIDATE CONSTRAINT "Refund_orderId_fkey";';
  END IF;
END $$;

-- ---------------------------------------------------------------------------------------------------------
-- Constraints Prisma cannot express (kept in sync with the NOTE in schema.prisma)
-- ---------------------------------------------------------------------------------------------------------

-- Keep only the newest PENDING_PAYMENT order per customer (older ones are unpaid duplicates from repeated checkouts).
UPDATE "Order" o
SET "status" = 'CANCELLED', "cancelledAt" = CURRENT_TIMESTAMP, "cancelReason" = 'superseded_by_migration'
WHERE o."status" = 'PENDING_PAYMENT'
  AND EXISTS (
    SELECT 1 FROM "Order" n
    WHERE n."userId" = o."userId"
      AND n."status" = 'PENDING_PAYMENT'
      AND (n."createdAt", n."id") > (o."createdAt", o."id")
  );

-- A customer can have at most one order awaiting payment. Concurrent checkouts cannot create two.
CREATE UNIQUE INDEX "Order_one_pending_per_user" ON "Order"("userId") WHERE "status" = 'PENDING_PAYMENT';

-- An order can have at most one successful payment ("succeeded" is the legacy fake-payment value).
CREATE UNIQUE INDEX "Payment_one_success_per_order" ON "Payment"("orderId") WHERE "status" IN ('captured', 'succeeded');

ALTER TABLE "Payment" ADD CONSTRAINT "Payment_status_check"
  CHECK ("status" IN ('created', 'attempted', 'authorized', 'captured', 'failed', 'review', 'succeeded')) NOT VALID;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_amount_positive" CHECK ("amount" > 0) NOT VALID;
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_amount_positive" CHECK ("amount" > 0) NOT VALID;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "Payment" WHERE "status" NOT IN ('created', 'attempted', 'authorized', 'captured', 'failed', 'review', 'succeeded')) THEN
    ALTER TABLE "Payment" VALIDATE CONSTRAINT "Payment_status_check";
  ELSE
    RAISE NOTICE 'Payment rows with an unexpected status exist; "Payment_status_check" left NOT VALID (enforced for new rows). Review, then VALIDATE.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM "Payment" WHERE "amount" <= 0) THEN
    ALTER TABLE "Payment" VALIDATE CONSTRAINT "Payment_amount_positive";
  END IF;
  IF NOT EXISTS (SELECT 1 FROM "Refund" WHERE "amount" <= 0) THEN
    ALTER TABLE "Refund" VALIDATE CONSTRAINT "Refund_amount_positive";
  END IF;
END $$;
