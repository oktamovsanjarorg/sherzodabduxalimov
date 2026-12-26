import { cx } from "@onatili/ui";

/** Telegram'ga o'xshash ko'rinish uchun umumiy bo'laklar: avatar va vaqt */

/** Telegram avatar ranglari: ism bo'yicha doim bir xil */
const COLORS = ["#e17076", "#faa774", "#a695e7", "#7bc862", "#6ec9cb", "#65aadd", "#ee7aae"];

export function TgAvatar({ id, name, size = 48, glyph }: { id: string; name: string; size?: number; glyph?: string }) {
  const hash = [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?";
  return (
    <span
      aria-hidden="true"
      className={cx("inline-flex shrink-0 select-none items-center justify-center rounded-full text-white", glyph ? "" : "font-medium")}
      style={{ width: size, height: size, background: glyph ? "#6ec9cb" : COLORS[hash % COLORS.length], fontSize: size * (glyph ? 0.42 : 0.36) }}
    >
      {glyph ?? initials}
    </span>
  );
}

/** «Eʼlonlar» kanali belgisi */
export const ChannelAvatar = ({ size }: { size: number }) => <TgAvatar id="announce" name="Eʼlonlar" glyph="📢" size={size} />;

const pad = (n: number) => String(n).padStart(2, "0");
export const hhmm = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const DAYS = ["Yak", "Du", "Se", "Chor", "Pay", "Ju", "Sha"];
const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];

/** Ro'yxatdagi vaqt: bugun — soat, shu hafta — kun nomi, eskisi — sana (Telegram kabi) */
export function listTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return hhmm(iso);
  const days = (now.getTime() - d.getTime()) / 86_400_000;
  if (days < 6) return DAYS[d.getDay()];
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${String(d.getFullYear()).slice(2)}`;
}

/** Chat ichidagi kun ajratgichi. Rejalashtirilgan eʼlonda «Ertaga» ham boʻladi */
export function dayLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const same = (shift: number) => d.toDateString() === new Date(now.getFullYear(), now.getMonth(), now.getDate() + shift).toDateString();
  if (same(0)) return "Bugun";
  if (same(-1)) return "Kecha";
  if (same(1)) return "Ertaga";
  return `${d.getDate()}-${MONTHS[d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : ""}`;
}

/** «Bugun 21:40», «Ertaga 08:00», «20-dekabr 18:05» */
export const dayTime = (iso: string) => `${dayLabel(iso)} ${hhmm(iso)}`;

/** Kun belgisi yozishma oʻrtasida */
export const DayMark = ({ children }: { children: string }) => (
  <p className="my-1 self-center rounded-full bg-ds-paper px-3 py-[3px] text-[13px] text-ds-ink2">{children}</p>
);
