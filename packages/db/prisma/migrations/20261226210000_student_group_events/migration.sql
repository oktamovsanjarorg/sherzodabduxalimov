-- CreateEnum
CREATE TYPE "StudentGroupEventKind" AS ENUM ('JOINED', 'MOVED', 'LEFT', 'ARCHIVED', 'RETURNED');

-- CreateTable
CREATE TABLE "StudentGroupEvent" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "kind" "StudentGroupEventKind" NOT NULL,
    "groupId" TEXT NOT NULL,
    "fromGroupId" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentGroupEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudentGroupEvent_at_idx" ON "StudentGroupEvent"("at");

-- CreateIndex
CREATE INDEX "StudentGroupEvent_studentId_at_idx" ON "StudentGroupEvent"("studentId", "at");

-- AddForeignKey
ALTER TABLE "StudentGroupEvent" ADD CONSTRAINT "StudentGroupEvent_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Guruh ko'p joydan o'zgaradi (davomat, o'quvchilar, havola, import, arxiv, birlashtirish): bittasi ham unutilmasin deb yozuvni bazaning o'zi qo'yadi.
-- Eski o'quvchilarga sana to'qilmaydi: hisob shu migratsiyadan boshlanadi.
CREATE FUNCTION "student_group_event"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  prev TEXT := NULL;
  was_archived BOOLEAN := FALSE;
  k "StudentGroupEventKind";
BEGIN
  IF TG_OP = 'UPDATE' THEN
    prev := OLD."groupId";
    was_archived := OLD."finishedAt" IS NOT NULL;
  END IF;
  IF NEW."groupId" IS NOT DISTINCT FROM prev THEN
    RETURN NULL;
  END IF;
  IF NEW."groupId" IS NULL THEN
    k := CASE WHEN NEW."finishedAt" IS NOT NULL AND NOT was_archived THEN 'ARCHIVED' ELSE 'LEFT' END;
  ELSIF prev IS NOT NULL THEN
    k := 'MOVED';
  ELSE
    k := CASE WHEN was_archived THEN 'RETURNED' ELSE 'JOINED' END;
  END IF;
  INSERT INTO "StudentGroupEvent" ("id", "studentId", "kind", "groupId", "fromGroupId", "at")
  VALUES (gen_random_uuid()::text, NEW."id", k, COALESCE(NEW."groupId", prev), CASE WHEN k = 'MOVED' THEN prev END, timezone('UTC', now()));
  RETURN NULL;
END;
$$;

CREATE TRIGGER "StudentProfile_group_event" AFTER INSERT OR UPDATE OF "groupId" ON "StudentProfile"
FOR EACH ROW EXECUTE FUNCTION "student_group_event"();
