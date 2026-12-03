import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme, type ThemePref } from "../lib/theme";

const OPTIONS: { value: ThemePref; label: string; Icon: typeof Sun }[] = [
  { value: "auto", label: "Avto", Icon: Monitor },
  { value: "light", label: "Yorug'", Icon: Sun },
  { value: "dark", label: "Qorong'i", Icon: Moon },
];

/** «Ko'proq» sahifasida: uchta tanlov. Avto — telefon yoki Telegram mavzusiga moslashadi */
export function ThemeSwitch() {
  const { pref, setPref } = useTheme();
  return (
    <section>
      <h2 className="label px-1">Ko'rinish</h2>
      <div className="card grid grid-cols-3 gap-1 p-1" role="radiogroup" aria-label="Ko'rinish">
        {OPTIONS.map(({ value, label, Icon }) => (
          <button
            key={value}
            role="radio"
            aria-checked={pref === value}
            onClick={() => setPref(value)}
            className={`flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition active:scale-95 ${
              pref === value ? "bg-brand text-white shadow-sm" : "text-ink-2 hover:bg-surface-3"
            }`}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>
    </section>
  );
}

/** Kompyuterdagi sidebar: bitta tugma, bosilganda Avto → Yorug' → Qorong'i */
export function ThemeCycleButton() {
  const { pref, setPref } = useTheme();
  const i = OPTIONS.findIndex((o) => o.value === pref);
  const { Icon, label } = OPTIONS[i];
  const next = OPTIONS[(i + 1) % OPTIONS.length];
  return (
    <button
      className="btn-ghost h-8 w-8 rounded-lg p-0 text-ink-3"
      onClick={() => setPref(next.value)}
      title={`Ko'rinish: ${label}. Bosing: ${next.label}`}
      aria-label={`Ko'rinish: ${label}`}
    >
      <Icon size={15} />
    </button>
  );
}
