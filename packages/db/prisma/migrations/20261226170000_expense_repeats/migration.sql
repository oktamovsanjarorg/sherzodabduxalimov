-- AlterEnum
ALTER TYPE "ExpenseCategory" ADD VALUE 'PARTNER';

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "clientKey" TEXT,
ADD COLUMN     "repeats" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "until" DATE;

-- CreateIndex
CREATE UNIQUE INDEX "Expense_clientKey_key" ON "Expense"("clientKey");
