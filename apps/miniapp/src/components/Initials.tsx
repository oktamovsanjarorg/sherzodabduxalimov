import { cx } from "@onatili/ui";

/** «Malika Allayarova» -> «MA» */
const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => [...w][0]?.toUpperCase() ?? "")
    .join("");

/** Ism harflari doirada. Oʻlchami `className` bilan (size-10 text-[15px]) */
export function Initials({ name, className }: { name: string; className: string }) {
  return (
    <span aria-hidden="true" className={cx("grid flex-none place-items-center rounded-full bg-ds-soft font-[650] text-ds-brand-ink", className)}>
      {initials(name)}
    </span>
  );
}
