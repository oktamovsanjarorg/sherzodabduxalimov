-- Sinov natijasi ikki qismda yuboriladi: test qismi (publishedAt, notifiedAt) va yozma ish / umumiy natija (yangi ustunlar).
ALTER TABLE "ExternalTest" ADD COLUMN "essayPublishedAt" TIMESTAMP(3);
ALTER TABLE "ExternalResult" ADD COLUMN "essayNotifiedAt" TIMESTAMP(3);

-- Avval e'lon qilingan sinovlarda yozma ish ham birga ochilgan: ko'rinib turgan ball yo'qolmasin, eski xabar qayta bormasin.
UPDATE "ExternalTest" SET "essayPublishedAt" = "publishedAt" WHERE "publishedAt" IS NOT NULL;
UPDATE "ExternalResult" SET "essayNotifiedAt" = "notifiedAt" WHERE "notifiedAt" IS NOT NULL AND "essayScore" IS NOT NULL;
