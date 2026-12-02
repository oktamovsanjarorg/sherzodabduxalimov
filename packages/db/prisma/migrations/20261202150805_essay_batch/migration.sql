-- AlterTable
ALTER TABLE "Essay" ADD COLUMN     "batchId" TEXT;

-- CreateTable
CREATE TABLE "EssayBatch" (
    "id" TEXT NOT NULL,
    "groupId" TEXT,
    "groupName" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EssayBatch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EssayBatch_createdAt_idx" ON "EssayBatch"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Essay_batchId_userId_key" ON "Essay"("batchId", "userId");

-- AddForeignKey
ALTER TABLE "Essay" ADD CONSTRAINT "Essay_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "EssayBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EssayBatch" ADD CONSTRAINT "EssayBatch_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EssayBatch" ADD CONSTRAINT "EssayBatch_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

