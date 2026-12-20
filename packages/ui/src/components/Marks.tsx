import { cx } from "./cx";
import { useSurface } from "./surface";

/** Sertifikat darajasi (A+, B, C): oltin katak. Toʻq yashil blok ichida ochroq */
export function Grade({ value, className }: { value: string; className?: string }) {
  const deep = useSurface() === "deep";
  return (
    <span
      data-grade={value}
      className={cx(
        "inline-grid h-10 min-w-10 flex-none place-items-center rounded-[10px] px-2 font-ds-serif text-[19px] font-semibold leading-none",
        deep ? "bg-[#e9cf96] text-[#3c2c0c]" : "bg-ds-gold-soft text-ds-gold",
        className,
      )}
    >
      {value}
    </span>
  );
}

export interface AttendanceDay {
  /** keldi, kechikib keldi, kelmadi yoki belgilanmagan (sababli) */
  status: "present" | "late" | "absent" | "none";
  /** Katak ichidagi baho (faqat kelgan kunda) */
  grade?: number | null;
}

const DAY: Record<AttendanceDay["status"], string> = {
  present: "bg-ds-brand text-white",
  // Kechikdi: yarmi oltin (rangdan tashqari shakl bilan ham farqlanadi)
  late: "bg-[linear-gradient(135deg,rgb(var(--ds-gold))_50%,rgb(var(--ds-gold-soft))_0)] text-white",
  // Kelmadi: ichi boʻsh qizil ramka
  absent: "bg-ds-pen-soft shadow-[inset_0_0_0_1.5px_rgb(var(--ds-pen))]",
  none: "bg-ds-track",
};

/**
 * Davomat chizigʻi: har dars bitta katak, eskisidan yangisiga. Kelgan kun toʻla (ichida baho), kelmagan kun ichi boʻsh qizil ramka.
 * `label` ekran oʻquvchisi uchun butun chiziqni bir gap bilan aytadi («8 darsdan 7 tasiga keldi»).
 */
export function AttendanceStrip({ days, label, className }: { days: readonly AttendanceDay[]; label: string; className?: string }) {
  if (!days.length) return null;
  return (
    <span role="img" aria-label={label} className={cx("flex flex-wrap gap-1", className)}>
      {days.map((d, i) => (
        <i
          key={i}
          data-status={d.status}
          className={cx("block size-[22px] rounded-md text-center text-[12px] font-bold not-italic leading-[22px]", DAY[d.status])}
        >
          {d.status !== "absent" && d.status !== "none" && d.grade ? d.grade : null}
        </i>
      ))}
    </span>
  );
}
