import type { TodayResult } from "@onatili/shared";
import { Card, CardHead, fmtScore, Grade, List, Row, Score } from "@onatili/ui";
import { useNavigate } from "react-router-dom";
import { AppLink } from "../../components/AppLink";
import { dayMonth, dayWord, ymdOfIso } from "../../lib/dates";
import { R } from "../../lib/routes";

/**
 * Oxirgi natijalar: esse (ustoz bahosi siyohda, AI taxmini qalamda) va eʼlon qilingan sinov.
 * Guruh oʻquvchisida natija boʻlmasa ham karta chiqadi: nima qachon paydo boʻlishi yozilgan.
 */
export function ResultsCard({ results, today }: { results: TodayResult[]; today: string }) {
  const navigate = useNavigate();
  return (
    <Card flush data-testid="today-results">
      <CardHead title="Oxirgi natijalar" className="!mb-0 px-4 pb-1 pt-4" right={results.length ? <AppLink to={R.results}>Hammasi</AppLink> : undefined} />
      {results.length === 0 ? (
        <p className="px-4 pb-4 text-ds-sm text-ds-ink2">Hali natija yoʻq. Birinchi esse yoki sinovdan keyin baho shu yerda chiqadi.</p>
      ) : (
        <List>
          {results.map((r) =>
            r.kind === "ESSAY" ? (
              <Row
                key={r.id}
                title={<span className="block truncate">{r.title}</span>}
                sub={`${r.source === "AI" ? "AI taxmini" : "Ustoz bahosi"}, ${dayWord(ymdOfIso(r.date), today)}`}
                value={<Score value={r.score} max={r.max} ai={r.source === "AI"} />}
                chevron
                onClick={() => navigate(R.essay(r.id))}
              />
            ) : (
              <Row
                key={r.id}
                icon={r.grade ? <Grade value={r.grade} /> : undefined}
                title={r.takenAt ? `${r.title}, ${dayMonth(ymdOfIso(r.takenAt))}` : r.title}
                sub={`${r.testOnly ? "Test qismi, " : ""}${r.participants} kishidan ${r.rank}-oʻrin`}
                value={r.scaledScore !== null ? fmtScore(r.scaledScore) : `${Math.round(r.percent)}%`}
                chevron
                onClick={() => navigate(R.test(r.id))}
              />
            ),
          )}
        </List>
      )}
    </Card>
  );
}
