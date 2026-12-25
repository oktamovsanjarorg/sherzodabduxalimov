import type { EssayConfig, EssayModeName } from "./essay-types";

const TRIAL_USED = "Bepul tekshiruv ishlatilgan. Yana ochish qadamlari «Bugun» sahifasida";

/** Yangi esse tayyorligi: telefonda yozilganmi va nechta varaq rasmi bor */
export interface EssaySource {
  typed: boolean;
  photos: number;
}

export interface EssayModeOptions {
  /** AI bugun yana nechta esse tekshiradi */
  left: number;
  /** Tanlab bo'lmasa sababi, bo'lsa null */
  aiOff: string | null;
  teacherOff: string | null;
  /** Ustozga yuborsa bo'ladi, lekin avval varaq rasmi kerak (esse telefonda yozilgan) */
  teacherNeedsPhoto: boolean;
}

/** «Kim tekshirsin?»: qaysi tekshiruv ochiq va nega yopiq */
export function essayModeOptions(c: EssayConfig | undefined, s: EssaySource): EssayModeOptions {
  const left = c ? Math.max(0, c.aiDailyLimit - c.aiUsedToday) : 0;
  const aiOff = c?.aiTrialUsed
    ? TRIAL_USED
    : !c?.aiEnabled
      ? "Hozircha oʻchiq"
      : left <= 0
        ? "Bugungi limit tugadi"
        : !s.typed && !c.aiPhotoEnabled
          ? "Hozircha faqat yozilgan matnni tekshiradi"
          : null;
  const teacherOff = !c?.teacherPriceUzs && !c?.staffPreview ? "Tez orada" : null;
  return { left, aiOff, teacherOff, teacherNeedsPhoto: !teacherOff && s.typed && s.photos === 0 };
}

/**
 * Qaysi tekshiruv tanlangan turadi. O'quvchi tanlagani birinchi; tanlamagan (yoki tanlagani yopilgan) bo'lsa:
 * varaqqa yozilgan esse — ustozga, telefonda yozilgani — AIga (ustozga avval varaq rasmi kerak).
 */
export function chooseEssayMode(o: EssayModeOptions, picked: EssayModeName | null, typed: boolean): EssayModeName | null {
  const open = (m: EssayModeName) => (m === "AI" ? !o.aiOff : !o.teacherOff && !o.teacherNeedsPhoto);
  const order: EssayModeName[] = typed ? ["AI", "TEACHER"] : ["TEACHER", "AI"];
  return [picked, ...order].find((m): m is EssayModeName => !!m && open(m)) ?? null;
}
