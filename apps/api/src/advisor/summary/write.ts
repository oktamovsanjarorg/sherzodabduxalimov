/** «AI xulosasi»: ko'rsatma, javobni tekshirish va modelni tanlash */
import { uz } from "@onatili/shared";
import { z } from "zod";
import type { AskModel } from "../../ai/ask";
import { deepseekModel } from "../../ai/deepseek";
import { openaiModel } from "../../ai/openai";
import type { Env } from "../../config/env";

const MAX_LINE = 170;
/** Ustoz ekranda kutib turadi */
const TIMEOUT_MS = 20_000;

const SYSTEM = `Siz ona tili va adabiyot ustoziga yordam berasiz. Bitta oʻquvchining natijalari JSON koʻrinishida beriladi (ismi yoʻq). Ustoz uchun aynan ikkita qisqa gap yozing.

"holat": shu oʻquvchi haqida eng muhim gap, raqami bilan. Avval oʻzgarishni qarang: oxirgi sinov oldingilaridan ancha past yoki ancha yuqorimi. Oʻzgarish boʻlmasa, eng katta muammoni ayting: koʻp dars qoldirgani, past ball yoki juda zaif boʻlim.
"qadam": ustoz nimadan boshlashi kerakligi, bitta aniq ish. Odatda eng zaif boʻlimni nomi bilan ayting. Dars qoldirish asosiy sabab boʻlsa, davomatni ayting.

Qoidalar:
- Faqat JSONda bor raqam va nomlarni yozing. Farqni, oʻrtachani yoki yangi foizni oʻzingiz hisoblamang.
- JSONda yoʻq narsani aytmang: sababini taxmin qilmang, oʻquvchining xarakteri yoki oilasi haqida yozmang.
- Hamma roʻyxat yangi natijadan eskisiga qarab yozilgan: birinchisi eng oxirgisi. Sinov foizini faqat sinov foizi bilan, esse balini faqat esse bali bilan solishtiring.
- Boʻsh roʻyxat natija yoʻqligini bildiradi, yomon natija degani emas.
- Har gap koʻpi bilan 110 belgi. Oddiy, kundalik oʻzbek tili, lotin yozuvi. Qavs, tire, emoji, markdown va inglizcha soʻz yoʻq.
- Oʻquvchini ism bilan ham, «oʻquvchi A» deb ham atamang: «Natijasi tushgan», «Eng zaif joyi» kabi yozing.

Namuna (A, B, V harflari oʻrnida JSONdagi haqiqiy qiymat turadi):
{"holat": "Natijasi tushgan: A kungi sinovda B% edi, oxirgisida V%.", "qadam": "Eng koʻp xatosi matn bilan ishlashda, shundan boshlang."}

Javob faqat shu ikki maydonli JSON.`;

const reply = z.object({ holat: z.string(), qadam: z.string() });

const numbers = (s: string) => (s.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(",", "."));
/** Oʻzbek lotinidan boshqa yozuv: model baʼzan boshqa tilga oʻtib ketadi */
const FOREIGN = /[^\p{Script=Latin}\p{N}\p{P}\p{S}\p{Zs}\u02BB\u02BC]/u;
const SECOND_SENTENCE = /[.!?…]\s+\p{Lu}/u;

/** Javobni ustozga koʻrsatish mumkinmi. Yaroqsiz boʻlsa sababi (modelga qayta soʻrovda aytiladi) */
export function summaryProblem(lines: string[], facts: unknown): string | null {
  const known = new Set(numbers(JSON.stringify(facts)));
  const [state = "", step = ""] = lines;
  if (!state || !step) return "ikkala gap ham yozilishi kerak";
  if (lines.some((l) => l.length > MAX_LINE)) return "gap juda uzun, 110 belgidan oshmasin";
  if (lines.some((l) => SECOND_SENTENCE.test(l))) return "har maydonda faqat bitta gap boʻlsin";
  if (lines.some((l) => FOREIGN.test(l))) return "faqat oʻzbek lotin yozuvida yozing";
  if (!numbers(state).length) return "birinchi gapda JSONdagi raqam boʻlishi kerak";
  const invented = lines.flatMap(numbers).find((n) => !known.has(n));
  return invented ? `${invented} raqami JSONda yoʻq, faqat berilgan raqamlarni yozing` : null;
}

const tidy = (s: string) => {
  const t = uz(
    s
      .replace(/[*_#`]/g, "")
      .replace(/\s+/g, " ")
      .trim(),
  );
  return t && !/[.!?]$/.test(t) ? `${t}.` : t;
};

/** Ikki gapli xulosa. Birinchi javob qoidaga toʻgʻri kelmasa, sababi aytilib bir marta qayta soʻraladi */
export async function writeSummary(model: AskModel, facts: object): Promise<string[]> {
  const user = JSON.stringify(facts);
  let problem: string | null = null;
  for (let i = 0; i < 2; i++) {
    const fix: string = problem ? `\n\nOldingi javobingiz qabul qilinmadi: ${problem}.` : "";
    const r = await model.ask(SYSTEM, user + fix, reply);
    const lines = [tidy(r.holat), tidy(r.qadam)];
    problem = summaryProblem(lines, facts);
    if (!problem) return lines;
  }
  throw new Error(`AI xulosasi qoidaga toʻgʻri kelmadi: ${problem}`);
}

type AiEnv = Pick<Env, "AI_PROVIDER" | "OPENAI_API_KEY" | "OPENAI_MODEL" | "OPENAI_REVIEW_MODEL" | "DEEPSEEK_API_KEY" | "DEEPSEEK_MODEL">;

/** Esse taqrizini yozadigan model (oʻzbekchasi durustroq): OPENAI_REVIEW_MODEL, boʻlmasa OPENAI_MODEL. GPT kaliti yoʻq boʻlsa DeepSeek */
export function summaryModel(env: AiEnv): AskModel | null {
  if (env.AI_PROVIDER === "none") return null;
  if (env.OPENAI_API_KEY)
    return openaiModel({ apiKey: env.OPENAI_API_KEY, model: env.OPENAI_REVIEW_MODEL ?? env.OPENAI_MODEL, effort: "low", timeoutMs: TIMEOUT_MS });
  if (env.DEEPSEEK_API_KEY) return deepseekModel({ apiKey: env.DEEPSEEK_API_KEY, model: env.DEEPSEEK_MODEL, effort: "off", timeoutMs: TIMEOUT_MS });
  return null;
}
