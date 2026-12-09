import { STAFF_VIEW_LABELS, type StaffView } from "@onatili/shared";
import { GraduationCap, UsersRound } from "lucide-react";
import { useState } from "react";
import { api } from "../lib/api";
import { inTelegram } from "../lib/telegram";
import { useToast } from "../lib/toast";

const VIEWS: { view: StaffView; Icon: typeof GraduationCap }[] = [
  { view: "student", Icon: GraduationCap },
  { view: "parent", Icon: UsersRound },
];

/** Ilovani o'quvchi yoki ota-ona ko'zi bilan ochish. Telegram'dan tashqarida yo'q: ilova faqat Telegram ichida ishlaydi */
export function ViewSwitch() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!inTelegram()) return null;
  const go = async (view: StaffView) => {
    setBusy(true);
    try {
      const { url } = await api.appUrl();
      if (!url) throw new Error("Ilova manzili sozlanmagan");
      window.location.replace(`${url}/?view=${view}`);
    } catch (e) {
      setBusy(false);
      toast(e instanceof Error ? e.message : "Ilovani ochib bo'lmadi", "error");
    }
  };
  return (
    <div className="border-t border-line px-4 py-3">
      <p className="mb-2 text-[12px] font-semibold text-ink-4">Ilovani ko'rish</p>
      <div className="flex gap-2">
        {VIEWS.map(({ view, Icon }) => (
          <button key={view} type="button" className="btn flex-1 bg-surface px-2 text-ink-2" disabled={busy} onClick={() => void go(view)}>
            <Icon size={16} /> {STAFF_VIEW_LABELS[view]}
          </button>
        ))}
      </div>
    </div>
  );
}
