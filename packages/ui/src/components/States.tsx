import type { ReactNode } from "react";
import { Button } from "./Button";

/** Boʻsh holat: nima qachon chiqishi va hozir nima qilish mumkinligi yoziladi. Markazda (yagona istisno) */
export function EmptyState({ title, text, action, icon }: { title: ReactNode; text?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-6 py-8 text-center">
      {icon}
      <p className="font-ds-serif text-[23px] font-semibold leading-[1.2]">{title}</p>
      {text ? <p className="text-ds-sm text-ds-ink2">{text}</p> : null}
      {action ? <div className="mt-1.5">{action}</div> : null}
    </div>
  );
}

/** Xato holati: nima boʻlgani oddiy tilda va «Qayta urinish» */
export function ErrorState({ title = "Yuklab boʻlmadi", text, onRetry }: { title?: ReactNode; text?: ReactNode; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col gap-2.5 rounded-ds-card bg-ds-pen-soft p-4 text-ds-pen-ink">
      <p className="font-semibold">{title}</p>
      {text ? <p className="text-[14px]">{text}</p> : null}
      {onRetry ? (
        <Button variant="danger" size="sm" onClick={onRetry} className="self-start !bg-ds-paper">
          Qayta urinish
        </Button>
      ) : null}
    </div>
  );
}
