import type { SinovProgress, SinovStep } from "@onatili/shared";
import { Button, cx } from "@onatili/ui";
import { Check } from "lucide-react";

const MARK = { done: "bg-ds-brand text-white", now: "bg-ds-deep text-white", wait: "bg-ds-mute text-ds-ink2" };
const SAY = { done: "Bajarilgan: ", now: "Joriy: ", wait: "" };

/**
 * Sinovning 4 qadami: telefonda qatorma-qator, keng ekranda yonma-yon. Topilmagan ismlar soni faqat shu yerda,
 * «Bogʻlash» tugmasi yonida. `onLink` berilmasa (ismlar allaqachon ochiq) tugma chiqmaydi
 */
export function SinovSteps({ p, onLink, className }: { p: SinovProgress; onLink?: () => void; className?: string }) {
  return (
    <ol aria-label="Sinov qadamlari" className={cx("overflow-hidden rounded-ds-card bg-ds-paper xl:grid xl:grid-cols-4", className)}>
      {p.steps.map((s) => (
        <Step key={s.n} s={s} now={s.state === "todo" && s.n === p.current} onLink={s.n === 2 && p.unlinked > 0 ? onLink : undefined} />
      ))}
    </ol>
  );
}

function Step({ s, now, onLink }: { s: SinovStep; now: boolean; onLink?: () => void }) {
  const look = s.state === "done" ? "done" : now ? "now" : "wait";
  return (
    <li
      aria-current={now ? "step" : undefined}
      className={cx(
        "relative flex min-h-ds-row items-center gap-3 px-4 py-2.5 xl:grid xl:grid-cols-[40px_minmax(0,1fr)] xl:content-start xl:items-start xl:gap-y-2.5 xl:py-3.5",
        // Qatorlar orasida yotiq, ustunlar orasida tik chiziq
        "before:absolute before:left-4 before:right-0 before:top-0 before:h-px before:bg-ds-line first:before:hidden",
        "xl:before:bottom-3.5 xl:before:left-0 xl:before:right-auto xl:before:top-3.5 xl:before:h-auto xl:before:w-px",
        now && "bg-ds-soft",
      )}
    >
      <span aria-hidden="true" className={cx("grid size-10 flex-none place-items-center rounded-full font-[650]", MARK[look])}>
        {s.state === "done" ? <Check size={19} strokeWidth={2.4} /> : s.n}
      </span>
      <span className="min-w-0 flex-1">
        <span className="sr-only">{SAY[look]}</span>
        <span className="block font-[550] leading-[1.3]">{s.title}</span>
        <span className="block text-ds-sm text-ds-ink2">{s.hint}</span>
      </span>
      {onLink && (
        <Button size="sm" onClick={onLink} className="xl:col-start-2 xl:justify-self-start">
          Bogʻlash
        </Button>
      )}
    </li>
  );
}
