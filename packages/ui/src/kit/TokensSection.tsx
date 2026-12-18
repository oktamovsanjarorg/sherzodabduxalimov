import { contrast } from "../contrast";
import { COLORS, FONT_SIZE, type ColorToken } from "../tokens";

const TOKENS = Object.keys(COLORS) as ColorToken[];

/** Rang ustidagi yozuv oq yoki qora: qaysi biri yaxshiroq oʻqilsa */
const onColor = (hex: string) => (contrast(hex, "#ffffff") >= contrast(hex, "#111418") ? "#ffffff" : "#111418");

function Swatches({ mode }: { mode: 0 | 1 }) {
  return (
    <div className="rounded-ds-card bg-ds-paper p-4">
      <h3 className="mb-2.5 text-ds-h2 font-[650]">{mode === 0 ? "Yorugʻ" : "Tungi (Mini App)"}</h3>
      <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 lg:grid-cols-6">
        {TOKENS.map((t) => {
          const hex = COLORS[t][mode];
          return (
            <li
              key={t}
              data-token={t}
              className="flex h-[58px] flex-col justify-end rounded-ds-chip border border-ds-line px-2 py-1.5 text-ds-nav font-semibold"
              style={{ background: hex, color: onColor(hex) }}
            >
              <span>{t}</span>
              <span className="font-normal opacity-80">{hex}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const SCALE: { size: keyof typeof FONT_SIZE; cls: string; what: string; text: string }[] = [
  { size: "score-lg", cls: "font-ds-serif text-ds-score-lg font-semibold", what: "Katta ball", text: "21 / 24" },
  { size: "h1", cls: "font-ds-serif text-ds-h1 font-semibold tracking-[-0.01em]", what: "Sahifa nomi", text: "Oʻqituvchi va oʻquvchi" },
  { size: "note", cls: "font-ds-serif text-ds-note", what: "Ustoz soʻzi", text: "Xulosa qismi kuchli chiqibdi, punktuatsiyaga eʼtibor bering." },
  { size: "h2", cls: "text-ds-h2 font-[650]", what: "Blok nomi", text: "Oxirgi natijalar" },
  { size: "base", cls: "text-ds-base", what: "Asosiy matn", text: "Togʻ yoʻlida gʻoz uchdi: maʼno va sheʼr." },
  { size: "sm", cls: "text-ds-sm text-ds-ink2", what: "Ikkinchi matn", text: "Bugun, 2 varaq" },
  { size: "xs", cls: "text-ds-xs font-semibold", what: "Eng kichik", text: "AI taxmini" },
];

export function TokensSection() {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Swatches mode={0} />
      <Swatches mode={1} />
      <div className="rounded-ds-card bg-ds-paper p-4 lg:col-span-2">
        <h3 className="mb-2.5 text-ds-h2 font-[650]">Shrift: Onest va Brygada 1918</h3>
        <ul className="flex flex-col gap-3">
          {SCALE.map((s) => (
            <li key={s.size} className="flex flex-col gap-0.5 lg:flex-row lg:items-baseline lg:gap-4">
              <span className="w-44 flex-none text-ds-xs text-ds-ink2">
                {s.what}, {FONT_SIZE[s.size][0]}
              </span>
              <span data-type={s.size} className={s.cls}>
                {s.text}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
