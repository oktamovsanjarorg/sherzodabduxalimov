-- CreateEnum
CREATE TYPE "AbsenceReasonKind" AS ENUM ('SICK', 'FAMILY', 'OTHER');

-- CreateEnum
CREATE TYPE "AbsenceSource" AS ENUM ('MOTHER', 'FATHER', 'PARENT', 'STUDENT');

-- AlterTable
ALTER TABLE "Attendance" ADD COLUMN     "askAt" TIMESTAMP(3),
ADD COLUMN     "askedAt" TIMESTAMP(3),
ADD COLUMN     "reaskedAt" TIMESTAMP(3),
ADD COLUMN     "reasonAt" TIMESTAMP(3),
ADD COLUMN     "reasonBy" "AbsenceSource",
ADD COLUMN     "reasonKind" "AbsenceReasonKind",
ADD COLUMN     "reasonText" TEXT;

-- CreateTable
CREATE TABLE "AbsenceNotice" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "kind" "AbsenceReasonKind" NOT NULL,
    "text" TEXT,
    "by" "AbsenceSource" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AbsenceNotice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AbsencePrompt" (
    "telegramId" BIGINT NOT NULL,
    "attendanceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AbsencePrompt_pkey" PRIMARY KEY ("telegramId")
);

-- CreateIndex
CREATE UNIQUE INDEX "AbsenceNotice_studentId_date_key" ON "AbsenceNotice"("studentId", "date");

-- CreateIndex
CREATE INDEX "AbsencePrompt_attendanceId_idx" ON "AbsencePrompt"("attendanceId");

-- CreateIndex
CREATE INDEX "Attendance_askAt_idx" ON "Attendance"("askAt");

-- CreateIndex
CREATE INDEX "Attendance_askedAt_idx" ON "Attendance"("askedAt");

-- AddForeignKey
ALTER TABLE "AbsenceNotice" ADD CONSTRAINT "AbsenceNotice_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AbsencePrompt" ADD CONSTRAINT "AbsencePrompt_attendanceId_fkey" FOREIGN KEY ("attendanceId") REFERENCES "Attendance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

