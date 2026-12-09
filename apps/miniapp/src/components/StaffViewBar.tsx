import { STAFF_VIEWS, STAFF_VIEW_LABELS } from "@onatili/shared";
import { useNavigate } from "react-router-dom";
import { useStaffView } from "../lib/staffView";
import { haptic } from "../lib/telegram";

/** Faqat xodimga, sahifa tepasida: admin panel, o'quvchi va ota-ona ko'rinishi orasida almashish */
export function StaffViewBar() {
  const { view, setView } = useStaffView();
  const navigate = useNavigate();
  return (
    <div className="px-4 pt-[calc(theme(spacing.safe-top)+12px)]">
      <div role="group" aria-label="Ko'rinish" className="mx-auto flex max-w-md gap-1 rounded-2xl bg-hint/15 p-1">
        {STAFF_VIEWS.map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={v === view}
            onClick={() => {
              if (v === view) return;
              haptic();
              navigate("/", { replace: true });
              setView(v);
            }}
            className={`tap h-10 flex-1 rounded-xl text-sm font-bold ${v === view ? "bg-section text-brand shadow-sm" : "text-hint"}`}
          >
            {STAFF_VIEW_LABELS[v]}
          </button>
        ))}
      </div>
    </div>
  );
}
