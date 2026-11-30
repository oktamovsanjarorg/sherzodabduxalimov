-- AlterTable
ALTER TABLE "ExternalTest" ADD COLUMN     "publishedAt" TIMESTAMP(3);

-- Xabari yuborilgan testlar ochiq qoladi; yuborilmaganlari endi o'quvchiga ko'rinmaydi
UPDATE "ExternalTest" SET "publishedAt" = "notifiedAt" WHERE "notifiedAt" IS NOT NULL;
