import type { PrismaClient } from "@onatili/db";
import {
  ESSAY_AI_PAUSED,
  ESSAY_MAX_SCORE,
  ESSAY_SPECIAL,
  NO_ESSAY_ERROR,
  type EssayAnnotations,
  type PageAnnotations,
  type TextMark,
  countWords,
  isMostlyCyrillic,
  rubricScore,
  type EssaySpecialKey,
  formatScore,
} from "@onatili/shared";
import type { AiEssayResult } from "../ai/deepseek";
import type { SendFn } from "../billing/reminders";
import { esc } from "../notify/telegram";
import { isPaused } from "./ai-pause";

export type GradeFn = (topic: string, text: string, handwritten: boolean) => Promise<AiEssayResult>;
/** Varaq rasmlarini matnga aylantiradi (nisbiy yo'llar: essays/<id>/<n>.jpg) */
export type ReadFn = (imagePaths: string[]) => Promise<string>;
/** Xato iboralarning varaqdagi joyi: [ymin, xmin, ymax, xmax] 0..1000 */
export type LocateFn = (imagePaths: string[], phrases: string[]) => Promise<{ i: number; page: number; box: [number, number, number, number] }[]>;

/**
 * AI topgan xatolarni ustoz belgilari formatiga o'giradi:
 * qo'lyozmada — so'z tagiga qizil chiziq va ustida "Imlo: to'g'risi" yorlig'i; yozilgan matnda — matndagi o'rni.
 */
export async function aiAnnotations(
  mistakes: AiEssayResult["mistakes"],
  opts: { pages: string[]; text: string | null; locate?: LocateFn },
): Promise<EssayAnnotations | null> {
  if (!mistakes.length) return null;
  if (opts.pages.length && opts.locate) {
    const found = await opts
      .locate(
        opts.pages,
        mistakes.map((m) => m.wrong),
      )
      .catch(() => []);
    if (!found.length) return null;
    const pages: PageAnnotations[] = opts.pages.map(() => ({ strokes: [], marks: [] }));
    for (const f of found) {
      const m = mistakes[f.i];
      const [ymin, xmin, ymax, xmax] = f.box.map((v) => v / 1000);
      const y = Math.min(1, ymax + 0.004);
      pages[f.page].strokes.push({
        tool: "pen",
        width: 0.003,
        points: [
          [xmin, y],
          [xmax, y],
        ],
      });
      pages[f.page].marks.push({ x: xmin, y: ymin, type: m.type, note: m.right.slice(0, 120) || null });
    }
    return { pages, text: [] };
  }
  if (opts.text) {
    const marks: TextMark[] = [];
    const lower = opts.text.toLowerCase();
    for (const m of mistakes) {
      let at = opts.text.indexOf(m.wrong);
      if (at < 0) at = lower.indexOf(m.wrong.toLowerCase());
      if (at < 0) continue;
      const end = at + m.wrong.length;
      if (marks.some((x) => x.start < end && at < x.end)) continue;
      marks.push({ start: at, end, type: m.type, note: m.right.slice(0, 120) || null });
    }
    return marks.length ? { pages: [], text: marks } : null;
  }
  return null;
}

export { NO_ESSAY_ERROR };

/** Tekshirilmaydigan holatlar uchun tayyor tavsiyalar */
const SPECIAL_TIPS: Partial<Record<EssaySpecialKey, AiEssayResult["tips"]>> = {
  TOO_SHORT: [
    {
      focus: "parts",
      text: "Kamida 100 soʻz yozing: kirish (2–3 gap), asosiy qism (ikki qarash va shaxsiy fikr, dalillar bilan) va xulosa (2–3 gap).",
      example: null,
    },
    { focus: "evidence", text: "Har bir qarashni bitta hayotiy misol yoki dalil bilan asoslang — bu ham hajmni, ham mazmunni oshiradi.", example: null },
  ],
  CYRILLIC: [{ focus: "spelling", text: "Esse faqat lotin yozuvida yozilishi shart: toʻliq kirillcha esse tekshirilmaydi va 0 ball oladi.", example: null }],
  OFF_TOPIC: [
    {
      focus: "views",
      text: "Topshiriqdagi vaziyatni diqqat bilan oʻqing va asosiy qism hamda xulosada aynan shu vaziyat haqida fikr yuriting.",
      example: null,
    },
  ],
  COPIED: [{ focus: "style", text: "Vaziyat matnini yoki boshqa manbani koʻchirmang: fikrlarni oʻz soʻzlaringiz bilan bayon qiling.", example: null }],
  ONLY_INTRO: [{ focus: "parts", text: "Kirishdan keyin asosiy qism (ikki qarash, shaxsiy fikr, dalillar) va xulosani ham yozing.", example: null }],
};

/** AI tekshiruvi natijasi: saqlashga tayyor (ballni server hisoblagan) */
export interface EssayAssessment {
  special: EssaySpecialKey | null;
  criteria: { key: string; label: string; score: number; max: number; comment: string | null }[];
  total: number;
  mistakes: AiEssayResult["mistakes"];
  tips: AiEssayResult["tips"];
  annotations: EssayAnnotations | null;
  feedback: string | null;
  provider: string | null;
  analysis: object | null;
}

/**
 * Bitta esseni tekshirish yadrosi (bot essesi ham, offline test essesi ham shu orqali):
 * qo'lyozma bo'lsa o'qiydi (onRead bilan matn darhol saqlanadi), maxsus holatlarni server o'zi aniqlaydi,
 * qolganini AI'ga beradi, ballni mezon bo'yicha hisoblaydi va xatolarni varaqda belgilaydi.
 * null: varaqda esse topilmadi (NO_ESSAY_ERROR).
 */
export async function assessEssay(
  e: { prompt: string; text: string | null; imageUrls: string[] },
  deps: { grade: GradeFn; read?: ReadFn; locate?: LocateFn; onRead?: (text: string) => Promise<unknown> },
): Promise<{ text: string; result: EssayAssessment } | null> {
  const handwritten = e.imageUrls.length > 0;
  let text = e.text;
  if (!text && handwritten) {
    if (!deps.read) throw new Error("Qoʻlyozmani oʻqish sozlanmagan");
    const got = (await deps.read(e.imageUrls)).trim();
    if (!got || /^NO_ESSAY\b/.test(got) || (got.match(/\S+/g)?.length ?? 0) < 15) return null;
    text = got;
    // O'qilgan matn saqlanadi: qayta urinishda yana o'qilmaydi, ustoz ham ko'radi
    await deps.onRead?.(text);
  }
  if (!text) return null;

  // O'quvchi yozgan, lekin AI o'qiy olmagan so'z ([?]) ham so'z: bo'lmasa to'liq esse «100 so'zdan kam» bo'lib 2 ball oladi
  const words = countWords(text) + (text.match(/(?<!\S)\[\?\]/g)?.length ?? 0);
  // Mezon: to'liq kirillcha -> 0; 100 so'zdan kam -> 2 (tekshirilmaydi). Buni AI emas, server aniq hisoblaydi
  const auto: EssaySpecialKey | null = isMostlyCyrillic(text) ? "CYRILLIC" : words < 100 ? "TOO_SHORT" : null;
  const r = auto
    ? {
        special: auto,
        criteria: [],
        feedback: `${ESSAY_SPECIAL[auto].label}: mezon boʻyicha esse tekshirilmaydi va ${ESSAY_SPECIAL[auto].score} ball bilan baholanadi.${auto === "TOO_SHORT" ? ` Matningizda ${words} ta soʻz bor, kamida 100 ta kerak.` : ""}`,
        mistakes: [],
        tips: SPECIAL_TIPS[auto] ?? [],
      }
    : await deps.grade(e.prompt, text, handwritten);
  const special = (r.special ?? null) as EssaySpecialKey | null;
  const scored = rubricScore(special, r.criteria);
  const criteria = scored.criteria.map((c) => ({ ...c, comment: r.criteria.find((x) => x.key === c.key)?.comment ?? null }));
  // Xatolarni varaqda (yoki matnda) belgilash — topilmasa ham baho saqlanadi
  const annotations = await aiAnnotations(r.mistakes, { pages: handwritten ? e.imageUrls : [], text: handwritten ? null : text, locate: deps.locate }).catch(
    () => null,
  );
  return {
    text,
    result: {
      special,
      criteria,
      total: scored.total,
      mistakes: r.mistakes,
      tips: r.tips.length ? r.tips : ((special ? SPECIAL_TIPS[special] : undefined) ?? []),
      annotations,
      feedback: r.feedback || null,
      provider: "provider" in r ? ((r.provider as string | undefined) ?? null) : null,
      analysis: "analysis" in r ? ((r.analysis as object | undefined) ?? null) : null,
    },
  };
}

/** Bitta esseni AI bilan baholaydi va natijani saqlaydi. Worker chaqiradi; testda grade soxta bo'ladi. */
export async function gradeEssayJob(
  prisma: PrismaClient,
  essayId: string,
  grade: GradeFn,
  send: SendFn,
  miniAppUrl: string | undefined,
  read?: ReadFn,
  locate?: LocateFn,
) {
  const e = await prisma.essay.findUnique({ where: { id: essayId }, include: { user: { select: { telegramId: true } } } });
  if (!e || e.status !== "AI_CHECKING") return null; // o'chirilgan yoki allaqachon tekshirilgan
  const done = await assessEssay(e, {
    grade,
    read,
    locate,
    onRead: (text) => prisma.essay.updateMany({ where: { id: essayId }, data: { text } }).then(() => {}),
  });
  if (!done) {
    if (!e.text && e.imageUrls.length)
      await prisma.essay.updateMany({ where: { id: essayId, status: "AI_CHECKING" }, data: { status: "AI_FAILED", error: NO_ESSAY_ERROR } });
    return null;
  }
  const r = done.result;
  const total = r.total;
  // Holat va baho bitta tranzaksiyada: biri saqlanib, ikkinchisi saqlanmay qolishi (bahosiz "tekshirildi") mumkin emas
  const saved = await prisma.$transaction(async (tx) => {
    const { count } = await tx.essay.updateMany({ where: { id: essayId, status: "AI_CHECKING" }, data: { status: "AI_CHECKED", error: null } });
    if (!count) return false;
    await tx.essayReview.create({
      data: {
        essayId,
        source: "AI",
        provider: r.provider,
        criteria: r.criteria,
        special: r.special,
        mistakes: r.mistakes,
        tips: r.tips.length ? r.tips : undefined,
        annotations: r.annotations ?? undefined,
        analysis: r.analysis ?? undefined,
        totalScore: total,
        feedback: r.feedback,
      },
    });
    return true;
  });
  if (!saved) return null;
  // Ustoz kiritgan esse: o'quvchiga AI natijasi yuborilmaydi, ustoz baholagach xabar boradi
  if (e.user.telegramId !== null && !e.enteredById)
    await send(
      e.user.telegramId,
      `🤖 <b>AI essengizni tekshirdi</b>\n«${esc(e.prompt.slice(0, 80))}»\nTaxminiy ball: <b>${formatScore(total)} / ${ESSAY_MAX_SCORE}</b>`,
      miniAppUrl ? { text: "Natija va xatolarni koʻrish", webAppUrl: `${miniAppUrl.replace(/\/$/, "")}/essays/${essayId}` } : undefined,
    );
  return total;
}

/**
 * Barcha urinishlar tugadi: o'quvchi qayta urinishi mumkin (bugungi limitga hisoblanmaydi).
 * AI hisobi to'xtagan bo'lsa o'quvchi sababini ko'radi; esse hisob tiklangach o'zi qayta tekshiriladi (ai-pause.ts).
 */
export async function markEssayFailed(prisma: PrismaClient, essayId: string, message: string) {
  console.error(`[essay-ai] ${essayId}: ${message}`);
  await prisma.essay.updateMany({
    where: { id: essayId, status: "AI_CHECKING" },
    data: { status: "AI_FAILED", error: isPaused(message) ? ESSAY_AI_PAUSED : null, aiError: message.slice(0, 500) },
  });
}
