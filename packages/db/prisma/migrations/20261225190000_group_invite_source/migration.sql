-- Guruh havolasi (t.me/bot?start=g_<kod>) orqali kelgan, hali guruhga qo'shilmagan o'quvchi: qaysi guruhga taklif qilingan.
ALTER TABLE "StudentProfile" ADD COLUMN "invitedGroupId" TEXT;
ALTER TABLE "StudentProfile" ADD CONSTRAINT "StudentProfile_invitedGroupId_fkey" FOREIGN KEY ("invitedGroupId") REFERENCES "Group"("id") ON DELETE SET NULL ON UPDATE CASCADE;
