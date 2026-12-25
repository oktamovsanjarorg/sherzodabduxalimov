import { z } from "zod";
import type { ExternalAudience, ExternalTestDetail, ExternalTestSummary } from "./external-types";
import { formatDay, formatWhen } from "./format";
import { tashkentToday } from "./period";

/** Natijani bog'lash: o'quvchiga, olib tashlash (null) yoki «ro'yxatda yo'q (begona)» */
export const externalLinkBody = z.object({
  studentId: z.string().max(40).nullable(),
  outsider: z.boolean().optional(),
});
export type ExternalLinkInput = z.infer<typeof externalLinkBody>;

/** Natijaning qaysi qismi yuboriladi (berilmasa test qismi) */
export const externalNotifyBody = z.object({ part: z.enum(["TEST", "ESSAY"]).default("TEST") });

/** Yozma ishda AI taklifi bitta ish uchun taxminiy narx (so'm). Haqiqiy sarf oldingi sinovlardan o'lchanadi (F-04) */
export const AI_ESSAY_COST_UZS = 230;

/** Taxminiy narx so'mda (yuzlikkacha yaxlitlangan), ming xonalari bo'sh joy bilan: «41 600» */
export function aiCostLabel(essays: number): string {
  const sum = Math.round((essays * AI_ESSAY_COST_UZS) / 100) * 100;
  return sum.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export type StepState = "done" | "todo" | "skip";

export interface SinovStep {
  n: 1 | 2 | 3 | 4;
  title: string;
  state: StepState;
  /** Qadam tagidagi qisqa holat */
  hint: string;
}

export interface SinovProgress {
  steps: SinovStep[];
  /** Hali bog'lanmagan va begona deb belgilanmagan ismlar */
  unlinked: number;
  /** Yozma ishi bo'lishi mumkin (milliy shkala), lekin ustoz bali yo'q qatnashchilar */
  ungraded: number;
  /** E'lon qilishga tayyor: ismlar bog'langan va yozma ish baholangan */
  ready: boolean;
  /** Ustoz hozir bajarishi kerak bo'lgan birinchi qadam (hammasi tayyor bo'lsa 4) */
  current: 1 | 2 | 3 | 4;
}

const waits = (a: ExternalAudience) => a.students + a.parents > 0;

/** Test qismi va umumiy natija hammaga yuborilganmi. Yangi bog'langan yoki keyin baholangan o'quvchi bo'lsa yana «kutmoqda» */
export const testPartSent = (t: Pick<ExternalTestDetail, "publishedAt" | "audience">) => !!t.publishedAt && !waits(t.audience);
export const essayPartSent = (t: Pick<ExternalTestDetail, "essayPublishedAt" | "essayAudience">) => !!t.essayPublishedAt && !waits(t.essayAudience);

const when = (iso: string | null) => (iso ? formatWhen(Date.parse(iso)) : "");

/** Sinov kuni soʻz bilan: «22-dekabr» (Toshkent kuni boʻyicha); sanasi yoʻq boʻlsa null */
export const sinovDay = (takenAt: string | null) => (takenAt ? formatDay(tashkentToday(Date.parse(takenAt))) : null);

/** Roʻyxat qatoridagi bajarilmagan ishlar: «1 ta ism bogʻlanmagan», «Yuborilmagan». Hammasi joyida boʻlsa boʻsh */
export function sinovTodo(t: Pick<ExternalTestSummary, "participants" | "matched" | "outsiders" | "publishedAt">): string[] {
  const unlinked = t.participants - t.matched - t.outsiders;
  return [...(unlinked > 0 ? [`${unlinked} ta ism bogʻlanmagan`] : []), ...(t.publishedAt ? [] : ["Yuborilmagan"])];
}

function sendState(t: ExternalTestDetail, hasEssay: boolean): { done: boolean; hint: string } {
  if (!t.publishedAt) return { done: false, hint: "Hali yuborilmagan" };
  if (!testPartSent(t)) return { done: false, hint: "Yangi oluvchilar bor" };
  if (!hasEssay) return { done: true, hint: when(t.publishedAt) };
  if (essayPartSent(t)) return { done: true, hint: `Test: ${when(t.publishedAt)}. Umumiy natija: ${when(t.essayPublishedAt)}` };
  return { done: false, hint: t.essayPublishedAt ? "Yangi oluvchilar bor" : "Test yuborilgan, umumiy natija qoldi" };
}

/** Sinovning 4 qadami: fayl, ismlar, yozma ish, natijani yuborish. Hammasi serverdagi ma'lumotdan hisoblanadi */
export function sinovProgress(t: ExternalTestDetail): SinovProgress {
  const unlinked = t.rows.filter((r) => !r.student && !r.outsider).length;
  const hasEssay = !!t.rasch;
  const ungraded = hasEssay ? t.rows.filter((r) => r.essayScore == null && !r.outsider).length : 0;
  const essayState: StepState = !hasEssay ? "skip" : ungraded === 0 ? "done" : "todo";
  const send = sendState(t, hasEssay);
  const steps: SinovStep[] = [
    { n: 1, title: "Fayl yuklandi", state: "done", hint: `${t.participants} ta natija` },
    unlinked
      ? { n: 2, title: `${unlinked} ta ism topilmadi`, state: "todo", hint: `Bogʻlansa, natija ${unlinked === 1 ? "unga" : "ularga"} ham boradi` }
      : { n: 2, title: "Ismlar", state: "done", hint: "Hammasi bogʻlangan" },
    {
      n: 3,
      title: "Yozma ish",
      state: essayState,
      hint: !hasEssay ? "Bu sinovda yozma ish yoʻq" : ungraded ? `${ungraded} ta baholanmagan` : "Hammasi baholangan",
    },
    {
      n: 4,
      title: send.done ? "Natija yuborildi" : "Natijani yuborish",
      state: send.done ? "done" : "todo",
      hint: send.hint,
    },
  ];
  const first = steps.find((s) => s.state === "todo");
  return { steps, unlinked, ungraded, ready: unlinked === 0 && ungraded === 0, current: first?.n ?? 4 };
}
