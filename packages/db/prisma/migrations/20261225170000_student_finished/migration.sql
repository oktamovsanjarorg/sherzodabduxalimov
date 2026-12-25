-- «O'qishni tugatgan» o'quvchi: qachon belgilangan va qaysi guruhdan chiqqan (qaytarish uchun).
-- Faqat yangi, bo'sh ustunlar qo'shiladi: mavjud yozuvlar o'zgarmaydi.
ALTER TABLE "StudentProfile" ADD COLUMN "finishedAt" TIMESTAMP(3),
ADD COLUMN "finishedGroupId" TEXT;
