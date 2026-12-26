/**
 * «AI xulosasi» uchun dalillar: faqat ball, foiz, sana va mavzu nomlari. AI'ga ism, telefon, maktab, ota-ona, guruh, to'lov
 * va esse matni BERILMAYDI (test: student-summary.e2e). Yangi maydon qo'shsangiz, shaxsiy ma'lumot emasligini tekshiring.
 */
import { NotFoundException } from "@nestjs/common";
import { ESSAY_MAX_SCORE, formatDay, formatScore, type StudentSkill, tashkentToday } from "@onatili/shared";
import { createHash } from "node:crypto";
import type { PrismaService } from "../../prisma/prisma.service";
import { DAY, dateDaysAgo, essayFacts, pct } from "../facts";
import { studentAdvice } from "../student-advice";

/** Shuncha kun kirmagan bo'lsa aytiladi. Undan kam bo'lsa sana berilmaydi: har kirganida «yangi ma'lumot» bo'lib qolmasin */
const IDLE_DAYS = 10;
/** Ko'rsatma o'zgarsa oshiriladi: eski xulosa «Yangilash»da qayta so'raladi */
const VERSION = 1;

/** Yil yozilmaydi: natijalar yangisidan eskisiga tartibda turadi */
const day = (d: Date) => {
  const ymd = tashkentToday(d.getTime());
  return formatDay(ymd, { today: ymd });
};

const profileSelect = () => ({
  school: true,
  address: true,
  contacts: { select: { name: true } },
  parents: { select: { parent: { select: { firstName: true, lastName: true } } } },
  user: { select: { id: true, firstName: true, lastName: true, username: true, lastAppAt: true } },
  attendance: { where: { date: { gte: dateDaysAgo(30) } }, select: { status: true, reasonKind: true } },
});

/** Maktab va manzildagi umumiy so'zlar o'zi hech kimni bildirmaydi: shu so'zli mavzu tushib qolmasin */
const COMMON = /^(maktab|sinf|litsey|kollej|universitet|institut|tuman|shahar|viloyat|mahalla)/;
const words = (s: string) => (s.toLowerCase().match(/[\p{L}\p{M}'’‘ʻʼ`]{4,}/gu) ?? []).filter((w) => !COMMON.test(w));

/** Mavzu nomini xodim yozadi: ichida o'quvchi yoki ota-onaning ismi, maktabi yoki telefon raqami bo'lsa, shu qator AI'ga berilmaydi */
export function withoutPrivate<T extends { label: string }>(items: T[], personal: (string | null | undefined)[]): T[] {
  const secret = new Set(personal.flatMap((p) => words(p ?? "")));
  return items.filter((i) => !/\d{5,}|@|\d+\s*-?\s*maktab/i.test(i.label) && !words(i.label).some((w) => secret.has(w)));
}

const SOURCE: Record<StudentSkill["from"], string> = { sinov: "oxirgi sinov", app: "ilovadagi testlar", essay: "esselar" };
const skills = (list: StudentSkill[]) =>
  list.slice(0, 5).map((s) => ({ nomi: s.label.replace(/^Esse: /, "").slice(0, 80), foiz: s.percent, manba: SOURCE[s.from] }));

function results(prisma: PrismaService, studentId: string, userId: string) {
  return Promise.all([
    prisma.externalResult.findMany({
      where: { studentId, test: { takenAt: { not: null } } },
      orderBy: { test: { takenAt: "desc" } },
      take: 5,
      select: { percent: true, scaledScore: true, grade: true, essayScore: true, test: { select: { takenAt: true } } },
    }),
    prisma.attempt.findMany({
      where: { userId, status: { in: ["SUBMITTED", "EXPIRED"] }, maxScore: { gt: 0 }, finishedAt: { not: null } },
      orderBy: { finishedAt: "desc" },
      take: 6,
      select: { score: true, maxScore: true, finishedAt: true },
    }),
    prisma.essay.findMany({
      where: { userId, reviews: { some: {} } },
      orderBy: { createdAt: "desc" },
      take: 5,
      // Mavzu va matn olinmaydi: faqat ball va xato turlari
      select: { createdAt: true, reviews: { orderBy: { createdAt: "desc" }, select: { source: true, totalScore: true, criteria: true, mistakes: true } } },
    }),
    prisma.lessonProgress.count({ where: { userId, completedAt: { not: null } } }),
  ]);
}

export async function summaryFacts(prisma: PrismaService, studentId: string) {
  const sp = await prisma.studentProfile.findUnique({ where: { id: studentId }, select: profileSelect() });
  if (!sp) throw new NotFoundException("Oʻquvchi topilmadi");
  const u = sp.user;
  const [advice, [sinov, tests, essays, lessons]] = await Promise.all([studentAdvice(prisma, studentId), results(prisma, studentId, u.id)]);
  const family = sp.parents.flatMap((p) => [p.parent.firstName, p.parent.lastName]);
  const personal = [u.firstName, u.lastName, u.username, sp.school, sp.address, ...sp.contacts.map((c) => c.name), ...family];
  // Ustoz bahosi bor bo'lsa u, bo'lmasa AI'niki
  const reviews = essays.map((e) => ({ at: e.createdAt, r: e.reviews.find((r) => r.source === "TEACHER") ?? e.reviews[0] }));
  const mistake = essayFacts(reviews.flatMap((x) => (x.r ? [x.r] : []))).mistakes[0];
  const count = (st: string) => sp.attendance.filter((a) => a.status === st).length;
  const told = sp.attendance.filter((a) => a.status === "ABSENT" && a.reasonKind).length;
  const idle = !u.lastAppAt || Date.now() - u.lastAppAt.getTime() >= IDLE_DAYS * DAY;

  const facts = {
    sinovlar: {
      eng_yuqori_ball: 75,
      yangisidan_eskisiga: sinov.map((r) => ({
        sana: r.test.takenAt ? day(r.test.takenAt) : null,
        togri_javob_foizi: Math.round(r.percent),
        ...(r.scaledScore === null ? {} : { ball: formatScore(r.scaledScore) }),
        ...(r.grade ? { daraja: r.grade } : {}),
        ...(r.essayScore === null ? {} : { yozma_ish_bali: formatScore(r.essayScore) }),
      })),
    },
    zaif_bolimlar: skills(withoutPrivate(advice.weaknesses, personal)),
    kuchli_bolimlar: skills(withoutPrivate(advice.strengths, personal)),
    esselar: {
      eng_yuqori_ball: ESSAY_MAX_SCORE,
      yangisidan_eskisiga: reviews.flatMap((x) => (x.r ? [{ sana: day(x.at), ball: formatScore(x.r.totalScore) }] : [])),
      ...(mistake ? { eng_kop_xato_turi: mistake.label.toLowerCase(), xatolar_ichida_ulushi_foiz: mistake.share } : {}),
    },
    ilovadagi_testlar: {
      yangisidan_eskisiga: tests.map((a) => ({ sana: a.finishedAt ? day(a.finishedAt) : null, foiz: pct(a.score ?? 0, a.maxScore ?? 0) })),
    },
    oxirgi_30_kun_davomati: {
      darslar: sp.attendance.length,
      sababsiz_kelmagan: count("ABSENT") - told,
      ...(told ? { kelmagan_va_sababini_keyin_aytgan: told } : {}),
      sababli_kelmagan: count("EXCUSED"),
      kechikkan: count("LATE"),
    },
    ilova: { korgan_darslari: lessons, ...(idle ? { oxirgi_kirgani: u.lastAppAt ? day(u.lastAppAt) : "hali kirmagan" } : {}) },
  };
  return {
    facts,
    /** Bitta sinovda bo'limlar bor, xulosaga yetadi. Ilovadagi test va esse kamida ikkita bo'lsin */
    enough: sinov.length > 0 || tests.length + reviews.length >= 2,
    hash: createHash("sha256")
      .update(`${VERSION}:${JSON.stringify(facts)}`)
      .digest("hex"),
  };
}
export type SummaryFacts = Awaited<ReturnType<typeof summaryFacts>>["facts"];
