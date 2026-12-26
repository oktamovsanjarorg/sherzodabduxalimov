import { Card, CardHead, Hero, List, Row } from "@onatili/ui";
import { ListChecks, Lock, ScrollText, Shuffle, SpellCheck, type LucideIcon } from "lucide-react";

const GAMES: readonly { title: string; Icon: LucideIcon }[] = [
  { title: "Bugungi 5 savol", Icon: ListChecks },
  { title: "Toʻgʻri yozilganini top", Icon: SpellCheck },
  { title: "Maʼnodoshini top", Icon: Shuffle },
  { title: "Gʻazaldagi soʻz", Icon: ScrollText },
];

/** Oʻyinlar hali yoʻq: nima boʻlishi koʻrinadi, qatorlar xira, qulflangan va bosilmaydi (Sanjar qarori, 2026-12-26) */
export function GamesSection() {
  return (
    <>
      <Hero data-testid="games-soon">
        <p className="font-ds-serif text-[22px] font-semibold leading-[1.2]">Tez orada</p>
        <p className="text-ds-sm text-ds-on-deep">Bu yerda ona tili oʻyinlari boʻladi.</p>
      </Hero>
      <Card flush data-testid="games-list">
        <CardHead title="Oʻyinlar" className="!mb-0 px-4 pb-1 pt-4" />
        <div className="opacity-60">
          <List>
            {GAMES.map(({ title, Icon }) => (
              <Row
                key={title}
                icon={
                  <span className="grid size-9 place-items-center rounded-full bg-ds-soft">
                    <Icon size={18} strokeWidth={2.1} aria-hidden="true" />
                  </span>
                }
                title={title}
                value={<Lock size={18} role="img" aria-label="Hali yopiq" className="text-ds-ink2" />}
              />
            ))}
          </List>
        </div>
      </Card>
    </>
  );
}
