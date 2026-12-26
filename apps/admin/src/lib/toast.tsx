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
    setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), action ? 10_000 : tone === "error" ? 6000 : 3000);
  }, []);
  const close = (id: number) => setItems((s) => s.filter((t) => t.id !== id));
  return (
    <Ctx.Provider value={push}>
      {children}
      {/* Ilovalardagi kabi tepadan tushadigan xabar: markazda, shaffof fon ustida */}
      <Stack className="top-[calc(var(--safe-top)+10px)]" items={items.filter((t) => !t.action)} onClose={close} />
      {/* «Qaytarish» tugmalisi pastda: barmoq yetadigan joyda, menyu ustida */}
      <Stack className="bottom-[calc(var(--tabbar-h)+10px)] md:bottom-5" items={items.filter((t) => t.action)} onClose={close} />
    </Ctx.Provider>
  );
}

function Stack({ items, className, onClose }: { items: Toast[]; className: string; onClose: (id: number) => void }) {
  return (
    <div className={`pointer-events-none fixed inset-x-0 z-[100] flex flex-col items-center gap-2 px-4 ${className}`}>
      {items.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`pointer-events-auto flex max-w-md animate-toast-in items-start gap-2.5 rounded-2xl px-4 py-3 text-[15px] font-semibold leading-snug shadow-raised backdrop-blur-xl sm:text-sm ${
            t.tone === "ok" ? "bg-ink/90 text-page" : "bg-red-600/95 text-white"
          }`}
        >
          {t.tone === "ok" ? <CheckCircle2 size={19} className="mt-px shrink-0 text-emerald-400" /> : <XCircle size={19} className="mt-px shrink-0" />}
          <span className="min-w-0 break-words">{t.text}</span>
          {t.action && (
            <button type="button" className="-my-3 min-h-11 flex-none pl-1 underline underline-offset-2" onClick={() => (t.action?.onClick(), onClose(t.id))}>
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

export const useToast = () => useContext(Ctx);
