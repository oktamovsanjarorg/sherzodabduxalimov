-- CreateEnum
CREATE TYPE "ChatReceiptStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DISMISSED');

-- CreateTable
CREATE TABLE "ChatReceipt" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "status" "ChatReceiptStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ChatReceipt_messageId_key" ON "ChatReceipt"("messageId");

-- CreateIndex
CREATE INDEX "ChatReceipt_status_createdAt_idx" ON "ChatReceipt"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "ChatReceipt" ADD CONSTRAINT "ChatReceipt_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ChatMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatReceipt" ADD CONSTRAINT "ChatReceipt_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
