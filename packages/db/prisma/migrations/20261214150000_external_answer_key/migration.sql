-- Offline test kalitini keyin tahrirlash: skaner harflari, asl baho va kalit o'zgarishlari (faqat yangi ustunlar)
ALTER TABLE "ExternalTest" ADD COLUMN "answerKey" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "ExternalTest" ADD COLUMN "keyEdits" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "ExternalResult" ADD COLUMN "scanAnswers" TEXT;
ALTER TABLE "ExternalResult" ADD COLUMN "choices" TEXT[] DEFAULT ARRAY[]::TEXT[];
