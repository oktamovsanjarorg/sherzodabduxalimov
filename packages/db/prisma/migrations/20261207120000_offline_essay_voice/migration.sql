-- AlterTable
ALTER TABLE "VoiceNote" ADD COLUMN     "externalResultId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "VoiceNote_externalResultId_key" ON "VoiceNote"("externalResultId");

-- AddForeignKey
ALTER TABLE "VoiceNote" ADD CONSTRAINT "VoiceNote_externalResultId_fkey" FOREIGN KEY ("externalResultId") REFERENCES "ExternalResult"("id") ON DELETE CASCADE ON UPDATE CASCADE;

