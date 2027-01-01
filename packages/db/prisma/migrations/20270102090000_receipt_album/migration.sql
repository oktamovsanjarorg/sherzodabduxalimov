-- AlterTable
ALTER TABLE "ChatMessage" ADD COLUMN     "albumId" TEXT;

-- CreateIndex
CREATE INDEX "ChatMessage_albumId_idx" ON "ChatMessage"("albumId");
