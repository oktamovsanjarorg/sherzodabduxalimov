-- Guruh essesi: «E'lon qilish». Avval o'quvchi baholangan essesini e'lonsiz ko'rardi va xabar olardi.
ALTER TABLE "EssayBatch" ADD COLUMN "publishedAt" TIMESTAMP(3);

-- Ustoz baholagan esselari bor guruh esselari: o'quvchilar ularni allaqachon ko'rgan va xabar olgan — e'lon qilingan deb belgilanadi
UPDATE "EssayBatch" b SET "publishedAt" = now()
WHERE EXISTS (
  SELECT 1 FROM "Essay" e JOIN "EssayReview" r ON r."essayId" = e.id
  WHERE e."batchId" = b.id AND r.source = 'TEACHER'
);
