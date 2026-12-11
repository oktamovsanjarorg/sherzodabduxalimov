-- O'quvchining o'z oylik narxi: null — guruhniki, 0 — bepul, boshqasi — chegirma
ALTER TABLE "StudentProfile" ADD COLUMN "feeUzs" INTEGER;

-- Ustoz bepul o'quvchini «1 so'm» deb belgilab kelgan: hamma to'lovi 1 so'm bo'lsa, bepul deb yoziladi (to'lov yozuvlari o'zgarmaydi).
-- Keyin to'liq summa to'lagani bo'lsa, u endi bepul emas: tegilmaydi
UPDATE "StudentProfile" s SET "feeUzs" = 0
WHERE EXISTS (SELECT 1 FROM "OfflinePayment" o WHERE o."studentId" = s."id" AND o."amountUzs" = 1)
  AND NOT EXISTS (SELECT 1 FROM "OfflinePayment" o WHERE o."studentId" = s."id" AND o."amountUzs" <> 1);
