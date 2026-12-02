-- AlterTable
ALTER TABLE "Essay" ADD COLUMN     "enteredById" TEXT;

-- AddForeignKey
ALTER TABLE "Essay" ADD CONSTRAINT "Essay_enteredById_fkey" FOREIGN KEY ("enteredById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
