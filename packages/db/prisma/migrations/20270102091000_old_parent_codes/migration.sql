-- AlterTable
ALTER TABLE "StudentProfile" ADD COLUMN     "oldParentCodes" TEXT[] DEFAULT ARRAY[]::TEXT[];
