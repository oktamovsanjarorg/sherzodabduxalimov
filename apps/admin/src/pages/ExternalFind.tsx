import { formatScore } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Badge, NoMatch } from "../components/ui";
import { LogoLoader } from "../components/LogoLoader";
import { api } from "../lib/api";
import { fmtDate } from "../lib/format";

const tone = (p: number) => (p >= 80 ? "green" : p >= 60 ? "blue" : p >= 40 ? "amber" : "red");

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
    <section className="mt-4">
      <h2 className="mb-2 text-sm font-bold text-ink-2">
        O'quvchilar natijalari ({res.data.length}
        {res.data.length >= 50 ? "+" : ""})
      </h2>
      <div className="card divide-y divide-line overflow-hidden">
        {res.data.map((r) => (
          <Link key={r.resultId} to={`/external/${r.testId}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">
                {r.student?.name ?? r.name}
                {r.student && r.student.name !== r.name && <span className="ml-1.5 text-xs font-normal text-ink-4">testda: {r.name}</span>}
              </p>
              <p className="truncate text-xs text-ink-3">
                {r.testTitle}
                {r.takenAt ? ` · ${fmtDate(r.takenAt)}` : ""}
                {r.scaledScore != null ? ` · ${formatScore(r.scaledScore)} ball` : ""}
                {r.grade ? ` · ${r.grade}` : ""}
                {r.essayScore != null ? ` · esse ${formatScore(r.essayScore)}/24` : ""}
                {!r.student && <span className="text-amber-700"> · platformada topilmagan</span>}
              </p>
            </div>
            <Badge tone={tone(r.percent)}>{formatScore(r.percent)}%</Badge>
            <ChevronRight size={16} className="text-ink-4" />
          </Link>
        ))}
      </div>
    </section>
  );
}
