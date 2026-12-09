/** Telegram'ga o'xshash ko'rinish uchun umumiy bo'laklar: avatar, vaqt, fon */

/** Telegram avatar ranglari: ism bo'yicha doim bir xil */
const COLORS = ["#e17076", "#faa774", "#a695e7", "#7bc862", "#6ec9cb", "#65aadd", "#ee7aae"];

export function TgAvatar({ id, name, size = 48 }: { id: string; name: string; size?: number }) {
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
      className="inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, background: COLORS[hash % COLORS.length], fontSize: size * 0.38 }}
    >
      {initials}
    </span>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
export const hhmm = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Ro'yxatdagi vaqt: bugun — soat, shu hafta — kun nomi, eskisi — sana (Telegram kabi) */
export function listTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return hhmm(iso);
  const days = (now.getTime() - d.getTime()) / 86_400_000;
  if (days < 6) return ["Yak", "Dush", "Sesh", "Chor", "Pay", "Jum", "Shan"][d.getDay()];
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${String(d.getFullYear()).slice(2)}`;
}

/** Chat ichidagi kun ajratgichi */
export function dayLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Bugun";
  if (d.toDateString() === new Date(now.getTime() - 86_400_000).toDateString()) return "Kecha";
  const months = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
  return `${d.getDate()}-${months[d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : ""}`;
}

/** Telegram fon rasmiga o'xshash: yumshoq yashil, mayda naqsh */
export const WALLPAPER = {
  backgroundColor: "#c9d9bf",
  backgroundImage:
    "radial-gradient(circle at 20% 30%, rgba(255,255,255,.18) 0 2px, transparent 3px), radial-gradient(circle at 70% 80%, rgba(255,255,255,.14) 0 2px, transparent 3px), radial-gradient(circle at 45% 60%, rgba(0,0,0,.035) 0 3px, transparent 4px)",
  backgroundSize: "46px 46px, 62px 62px, 38px 38px",
};
