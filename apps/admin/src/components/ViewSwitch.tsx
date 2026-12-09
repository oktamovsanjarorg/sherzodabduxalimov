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
    <div className="flex items-center gap-0.5" role="group" aria-label="Ilovani ko'rish">
      {VIEWS.map(({ view, Icon }) => (
        <button
          key={view}
          type="button"
          className="flex h-9 items-center gap-1 whitespace-nowrap rounded-lg px-1.5 text-[13px] font-medium text-ink-2 hover:bg-surface-3/70 hover:text-ink disabled:opacity-50"
          disabled={busy}
          onClick={() => void go(view)}
          title={`Ilovani ko'rish: ${STAFF_VIEW_LABELS[view]}`}
        >
          <Icon size={16} className="text-ink-3" /> {STAFF_VIEW_LABELS[view]}
        </button>
      ))}
    </div>
  );
}
