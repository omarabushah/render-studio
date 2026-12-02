-- CreateTable
CREATE TABLE IF NOT EXISTS "paypal_orders" (
    "id" TEXT NOT NULL,
    "paypalOrderId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tier" TEXT NOT NULL,
    "amountUsd" DECIMAL(10,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "status" TEXT NOT NULL DEFAULT 'created',
    "captureId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "paypal_orders_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "paypal_orders_paypalOrderId_key" ON "paypal_orders"("paypalOrderId");
CREATE INDEX IF NOT EXISTS "paypal_orders_userId_status_idx" ON "paypal_orders"("userId", "status");

DO $$ BEGIN
  ALTER TABLE "paypal_orders" ADD CONSTRAINT "paypal_orders_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
