-- AlterTable
ALTER TABLE "ChatMessage" ADD COLUMN     "problem" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "ChatMessage_problem_createdAt_idx" ON "ChatMessage"("problem", "createdAt");
