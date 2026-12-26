-- CreateEnum
CREATE TYPE "OfflineRest" AS ENUM ('WAIT', 'DISCOUNT');

-- AlterTable
ALTER TABLE "OfflinePayment" ADD COLUMN     "priceUzs" INTEGER,
ADD COLUMN     "receiptKey" TEXT,
ADD COLUMN     "rest" "OfflineRest";

-- CreateTable
CREATE TABLE "OfflinePaymentPart" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "amountUzs" INTEGER NOT NULL,
    "paidOn" DATE NOT NULL,
    "note" TEXT,
    "markedById" TEXT,
    "receiptKey" TEXT,
    "clientKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OfflinePaymentPart_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OfflinePaymentPart_clientKey_key" ON "OfflinePaymentPart"("clientKey");

-- CreateIndex
CREATE INDEX "OfflinePaymentPart_paymentId_idx" ON "OfflinePaymentPart"("paymentId");

-- AddForeignKey
ALTER TABLE "OfflinePaymentPart" ADD CONSTRAINT "OfflinePaymentPart_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "OfflinePayment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfflinePaymentPart" ADD CONSTRAINT "OfflinePaymentPart_markedById_fkey" FOREIGN KEY ("markedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

