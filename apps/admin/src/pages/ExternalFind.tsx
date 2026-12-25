import { formatScore, sinovDay } from "@onatili/shared";
import { Card, List } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { LinkRow } from "../components/LinkRow";
import { Badge, NoMatch } from "../components/ui";
import { LogoLoader } from "@onatili/ui/loader";
import { api } from "../lib/api";
import { R } from "../lib/routes";
import { tone } from "./sinov/tone";

function useDebounced(value: string, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/**
 * Testlar ro'yxatidagi qidiruv o'quvchi ismiga ham qaraydi: shu o'quvchining barcha offline natijalari.
 * Test ham, o'quvchi ham topilmasa «Hech narsa topilmadi» shu yerda chiqadi
 */
export function StudentFind({ q, noTests, onClear }: { q: string; noTests: boolean; onClear: () => void }) {
  const term = useDebounced(q.trim());
  const ready = term.length >= 2;
  const res = useQuery({ queryKey: ["external-find", term], queryFn: () => api.externalFind(term), enabled: ready });
  if (!q.trim()) return null;
  if (noTests && (term !== q.trim() || (ready && res.isPending))) return <LogoLoader small className="py-24" />;
  if (!res.data?.length || !ready) return noTests ? <NoMatch q={q} onClear={onClear} /> : null;
  return (
    <section>
      <h2 className="mb-2 px-1 text-ds-h2 font-[650]">
        Oʻquvchilar natijalari ({res.data.length}
        {res.data.length >= 50 ? "+" : ""})
      </h2>
      <Card flush>
        <List>
          {res.data.map((r) => (
            <LinkRow
              key={r.resultId}
              to={R.test(r.testId)}
              title={
                <>
                  {r.student?.name ?? r.name}
                  {r.student && r.student.name !== r.name && <span className="ml-1.5 text-ds-xs font-normal text-ds-ink2">testda: {r.name}</span>}
                </>
              }
              sub={
                <>
                  {[
                    r.testTitle,
                    sinovDay(r.takenAt),
                    r.scaledScore != null ? `${formatScore(r.scaledScore)} ball` : null,
                    r.grade,
                    r.essayScore != null ? `esse ${formatScore(r.essayScore)}/24` : null,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  {!r.student && <span className="block font-semibold text-ds-gold">Ism bogʻlanmagan</span>}
                </>
              }
              value={<Badge tone={tone(r.percent)}>{formatScore(r.percent)}%</Badge>}
            />
          ))}
        </List>
      </Card>
    </section>
  );
}
