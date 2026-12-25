-- O'quvchi kartasidagi «AI xulosasi». Faqat yangi jadval, mavjud ma'lumot o'zgarmaydi.
CREATE TABLE "StudentSummary" (
    "studentId" TEXT NOT NULL,
    "lines" TEXT[],
    "factsHash" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentSummary_pkey" PRIMARY KEY ("studentId")
);

ALTER TABLE "StudentSummary" ADD CONSTRAINT "StudentSummary_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
