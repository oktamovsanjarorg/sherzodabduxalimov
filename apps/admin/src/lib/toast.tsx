import { CheckCircle2, XCircle } from "lucide-react";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

type Action = { label: string; onClick: () => void };
type Toast = { id: number; text: string; tone: "ok" | "error"; action?: Action };
const Ctx = createContext<(text: string, tone?: Toast["tone"], action?: Action) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: Toast["tone"] = "ok", action?: Action) => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s, { id, text, tone, action }]);
    setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), tone === "error" || action ? 6000 : 3000);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      {/* Ilovalardagi kabi tepadan tushadigan xabar: markazda, shaffof fon ustida */}
      <div className="pointer-events-none fixed inset-x-0 z-[100] flex flex-col items-center gap-2 px-4" style={{ top: "calc(var(--safe-top) + 10px)" }}>
        {items.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex max-w-md animate-toast-in items-start gap-2.5 rounded-2xl px-4 py-3 text-[15px] font-semibold leading-snug shadow-raised backdrop-blur-xl sm:text-sm ${
              t.tone === "ok" ? "bg-ink/90 text-page" : "bg-red-600/95 text-white"
            }`}
          >
            {t.tone === "ok" ? <CheckCircle2 size={19} className="mt-px shrink-0 text-emerald-400" /> : <XCircle size={19} className="mt-px shrink-0" />}
            <span className="min-w-0">{t.text}</span>
            {t.action && (
              <button
                type="button"
                className="-my-3 min-h-11 flex-none pl-1 underline underline-offset-2"
                onClick={() => {
                  t.action?.onClick();
                  setItems((s) => s.filter((x) => x.id !== t.id));
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
