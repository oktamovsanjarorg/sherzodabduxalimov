import { useState, type ReactNode } from "react";
import { BasicsSection } from "./BasicsSection";
import { CameraSection } from "./CameraSection";
import { EssaySection } from "./EssaySection";
import { FormsSection } from "./FormsSection";
import { PanelSection } from "./PanelSection";
import { TokensSection } from "./TokensSection";

/** Kit boʻlimi: har R-01 boʻlagi oʻz boʻlimini shu roʻyxatga qoʻshadi */
const SECTIONS: { id: string; title: string; body: ReactNode }[] = [
  { id: "basics", title: "Asosiy komponentlar", body: <BasicsSection /> },
  { id: "essay", title: "Esse: siyoh va qalam", body: <EssaySection /> },
  { id: "forms", title: "Maydon, filtr, holat", body: <FormsSection /> },
  { id: "panel", title: "Panel: Tabs, Pane, Stat, Flow, Switch, Blocker, DateField", body: <PanelSection /> },
  { id: "camera", title: "Kamera, rasm, yuklanish", body: <CameraSection /> },
  { id: "tokens", title: "Rang va shrift", body: <TokensSection /> },
];

/**
 * /_kit: dizayn tizimining koʻrgazmasi (ikkala ilovada bir xil sahifa). Foydalanuvchiga havola berilmaydi:
 * dizaynni koʻzdan kechirish va Playwright testlari uchun. Maʼlumot soʻramaydi, kirish talab qilmaydi.
 */
export function KitPage() {
  const [dark, setDark] = useState(false);
  return (
    <div
      data-testid="kit"
      className={`${dark ? "ds-dark " : ""}min-h-screen bg-ds-ground font-ds text-ds-base text-ds-ink antialiased [font-variant-numeric:tabular-nums]`}
    >
      <div className="mx-auto flex max-w-[1180px] flex-col gap-4 px-3.5 pb-10 pt-4 lg:px-8 lg:pt-7">
        <header className="flex items-center gap-3 px-1">
          <div className="min-w-0 flex-1">
            <h1 className="font-ds-serif text-ds-h1 font-semibold tracking-[-0.01em] lg:text-ds-h1-lg">Dizayn tizimi</h1>
            <p className="text-ds-sm text-ds-ink2">Siyoh va qalam: tokenlar va komponentlar bitta joyda.</p>
          </div>
          <button
            type="button"
            aria-pressed={dark}
            onClick={() => setDark((d) => !d)}
            className="min-h-ds-tap rounded-ds-ctl bg-ds-soft px-3.5 text-[14px] font-semibold text-ds-brand-ink"
          >
            {dark ? "Yorugʻ rejim" : "Tungi rejim"}
          </button>
        </header>
        {SECTIONS.map((s) => (
          <section key={s.id} data-testid={`kit-${s.id}`} className="flex flex-col gap-3">
            <h2 className="px-1.5 pt-1.5 text-ds-sm font-semibold text-ds-ink2">{s.title}</h2>
            {s.body}
          </section>
        ))}
      </div>
    </div>
  );
}
