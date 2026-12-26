import { dayWith } from "./format";
import { tashkentToday } from "./period";
import type { FollowUpView } from "./stats-types";
import type { StudentCall } from "./student-card";

/** GET /admin/payment-followups/:studentId — «Toʻlamadi» oynasi uchun */
export interface FollowUps {
  /** Ota-onasining raqamlari (o'quvchiniki qatorning o'zida bor) */
  parents: StudentCall[];
  /** Yangisi birinchi */
  notes: FollowUpView[];
}

/** «20-dekabr» va «maosh olgach toʻlaymiz dedi»: oldingi yozuvlar ro'yxatidagi bitta qator */
export function followUpLine(f: Pick<FollowUpView, "kind" | "note" | "promisedAt" | "createdAt">, today = tashkentToday()): { day: string; text: string } {
  const what = {
    CALL: "qoʻngʻiroq qildim",
    MESSAGE: "xabar yozdim",
    PROMISE: f.promisedAt ? `${dayWith(f.promisedAt, "da", today)} toʻlayman dedi` : "toʻlashga vaʼda berdi",
    REASON: "",
    BOT: "bot eslatma yubordi",
  }[f.kind];
  return { day: dayWith(tashkentToday(Date.parse(f.createdAt)), "", today), text: [what, f.note].filter(Boolean).join(", ") };
}
