import { Button, Hero } from "@onatili/ui";
import { Lock, Play } from "lucide-react";

/** Boʻlim tepasidagi bitta ish: qaysi dars yoki sinovdan boshlash */
export function PracticeHero(p: { sub: string; title: string; button: string; locked?: boolean; onClick: () => void }) {
  const Icon = p.locked ? Lock : Play;
  return (
    <Hero data-testid="practice-hero">
      <p className="text-ds-sm text-ds-on-deep">{p.sub}</p>
      <p className="break-words font-ds-serif text-[22px] font-semibold leading-[1.2]">{p.title}</p>
      <Button full className="mt-1" onClick={p.onClick}>
        <Icon size={19} aria-hidden="true" />
        {p.button}
      </Button>
    </Hero>
  );
}
