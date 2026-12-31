import type { Prisma, PrismaClient } from "@onatili/db";

/**
 * Arxivdagi (ketgan yoki o'qishni tugatgan) o'quvchi: belgilangan va hozir hech qaysi guruhda emas. Guruhga qayta qo'shilsa (qaysi yo'l bilan
 * bo'lmasin) o'zi oddiy o'quvchi bo'lib qoladi, shuning uchun ikkala shart birga tekshiriladi.
 */
export const finishedWhere = { finishedAt: { not: null }, groupId: null } satisfies Prisma.StudentProfileWhereInput;

/** Guruhga qo'shilganda arxiv belgisi olib tashlanadi: keyin oddiy chiqarilsa, «Arxiv»da qayta chiqib qolmasin */
export const notFinished = { finishedAt: null, finishedGroupId: null };

export const finishedSelect = { finishedAt: true, groupId: true } satisfies Prisma.StudentProfileSelect;
type Finished = { finishedAt: Date | null; groupId: string | null } | null | undefined;

export const isFinished = (s: Finished) => !!s?.finishedAt && s.groupId === null;

/** Obuna o'qishni tugatishdan oldin boshlangan: «uzaytiring» deb eslatilmaydi. Keyin o'zi yangi obuna olsa, odatdagidek */
export const endedWithStudy = (sub: { startsAt: Date }, s: Finished) => !!s?.finishedAt && s.groupId === null && sub.startsAt < s.finishedAt;

export const archiveSelect = { finishedAt: true, finishedGroupId: true, groupId: true } satisfies Prisma.StudentProfileSelect;

/** Arxivdagi o'quvchi o'qigan guruh (keyin kelgan chekni yozish uchun). Arxivda bo'lmasa null */
export async function finishedGroup(prisma: Pick<PrismaClient, "group">, s: Finished & { finishedGroupId: string | null }) {
  if (!isFinished(s) || !s?.finishedGroupId) return null;
  return prisma.group.findUnique({ where: { id: s.finishedGroupId }, select: { id: true, monthlyFeeUzs: true } });
}
