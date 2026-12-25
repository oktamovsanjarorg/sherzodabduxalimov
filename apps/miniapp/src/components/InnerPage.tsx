import { Foot, Page } from "@onatili/ui";
import { ChevronLeft } from "lucide-react";
import { createContext, useContext, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useBackButton } from "../lib/hooks";
import { isInTelegram } from "../lib/telegram";
import { SafeTopBar } from "./AppLayout";

const FootSlot = createContext<HTMLElement | null>(null);

/** Sahifa ichidagi istalgan joydan pastdagi asosiy amal panelini chiqarish (holatga qarab o'zgaradigan sahifalar uchun) */
export function PageFoot({ children }: { children: ReactNode }) {
  const slot = useContext(FootSlot);
  return slot ? createPortal(<Foot className="mx-auto w-full max-w-xl">{children}</Foot>, slot) : null;
}

/**
 * Pastki menyusiz ichki sahifa (redesign): «orqaga» Telegram tugmasi bilan, pastda asosiy amal (`foot` yoki `PageFoot`).
 * Telegram'dan tashqarida (brauzerda) Orqaga tugmasi sahifaning o'zida chiqadi.
 */
export function InnerPage({
  back,
  backLabel = "Orqaga",
  foot,
  testId,
  children,
}: {
  back: () => void;
  backLabel?: string;
  foot?: ReactNode;
  testId?: string;
  children: ReactNode;
}) {
  useBackButton(back);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <FootSlot.Provider value={slot}>
      <div className="flex min-h-full flex-col bg-ds-ground font-ds" data-testid={testId}>
        <SafeTopBar />
        <Page className="mx-auto w-full max-w-xl flex-1 !pt-[calc(theme(spacing.safe-top)+12px)]">
          {!isInTelegram && (
            <button type="button" onClick={back} className="-mb-1 flex min-h-ds-tap items-center gap-1 self-start text-ds-sm font-semibold text-ds-ink2">
              <ChevronLeft size={18} aria-hidden="true" /> {backLabel}
            </button>
          )}
          {children}
        </Page>
        <div ref={setSlot} className="sticky bottom-0 z-20 empty:hidden">
          {foot ? <Foot className="mx-auto w-full max-w-xl">{foot}</Foot> : null}
        </div>
      </div>
    </FootSlot.Provider>
  );
}
