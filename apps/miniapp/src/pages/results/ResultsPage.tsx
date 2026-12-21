import type { MyExternalResult } from "@onatili/shared";
import { Button, Card, CardHead, EmptyState, ErrorState, fmtScore, Grade, List, Page, Row, Skeleton } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import { dayMonth, ymdOfIso } from "../../lib/dates";
import { R } from "../../lib/routes";
import { haptic } from "../../lib/telegram";
import { ScoreChart } from "./ScoreChart";

const MAX_TOTAL = 75;

const byDate = (a: MyExternalResult, b: MyExternalResult) => Date.parse(a.takenAt ?? "") - Date.parse(b.takenAt ?? "");

/** Oʻsish gapi: birinchi va oxirgi sinov farqi. Pasaygan boʻlsa ataylab yozilmaydi (faqat raqam chiziqda) */
function growthLine(points: readonly number[], grade: string | null): string | null {
  const first = points[0];
  const last = points[points.length - 1];
  if (first === undefined || last === undefined || points.length < 2) return null;
  const diff = last - first;
  const tail = grade ? ` Hozirgi darajangiz ${grade}.` : "";
  return diff > 0 ? `${points.length} sinovda ${fmtScore(diff)} ball oʻsdingiz.${tail}` : `${points.length} sinov natijasi chizilgan.${tail}`;
}

function TestRow({ t }: { t: MyExternalResult }) {
  const navigate = useNavigate();
  const when = t.takenAt ? `, ${dayMonth(ymdOfIso(t.takenAt))}` : "";
  return (
    <Row
      icon={t.grade ? <Grade value={t.grade} /> : undefined}
      title={`${t.title}${when}`}
      sub={`${t.testOnly ? "Test qismi, " : ""}${t.participants} kishidan ${t.rank}-oʻrin`}
      value={t.scaledScore !== null ? fmtScore(t.scaledScore) : `${Math.round(t.percent)}%`}
      chevron
      onClick={() => {
        haptic();
        navigate(R.test(t.id));
      }}
    />
  );
}

/** Onlayn test urinishlari (ilovada ishlangan): daraja yoki foiz */
function Attempts() {
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ["my-attempts"], queryFn: api.myAttempts });
  if (!q.data?.length) return null;
  return (
    <Card flush data-testid="results-attempts">
      <CardHead title="Onlayn testlar" className="!mb-0 px-4 pb-1 pt-4" />
      <List>
        {q.data.map((a) => (
          <Row
            key={a.id}
            title={a.testTitle}
            sub={a.essayPending ? "Esse tekshirilmoqda" : `${dayMonth(ymdOfIso(a.finishedAt))}, ${fmtScore(a.score)} / ${fmtScore(a.maxScore)} ball`}
            value={a.level && a.level !== "—" ? a.level : `${a.percent}%`}
            chevron
            onClick={() => navigate(`/attempt/${a.id}`)}
          />
        ))}
      </List>
    </Card>
  );
}

/** "Natijalar" tabining "Testlar" qismi (maket ilova-07): oʻsish chizigʻi, sinovlar roʻyxati, onlayn testlar */
export function ResultsPage() {
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ["my-externals"], queryFn: api.myExternals });
  const attempts = useQuery({ queryKey: ["my-attempts"], queryFn: api.myAttempts });
  const list = [...(q.data ?? [])].sort(byDate);
  const points = list.flatMap((t) => (t.scaledScore !== null && !t.testOnly ? [t.scaledScore] : []));
  const lastGrade = [...list].reverse().find((t) => t.grade)?.grade ?? null;
  const empty = q.isSuccess && !list.length && attempts.isSuccess && !attempts.data.length;

  return (
    <Page className="mx-auto w-full max-w-xl lg:max-w-5xl !pt-3" data-testid="results">
      {q.isError && !q.data && <ErrorState text="Internetni tekshirib, qayta urinib koʻring." onRetry={() => void q.refetch()} />}
      {q.isPending && (
        <Card aria-busy="true" aria-label="Yuklanmoqda">
          <Skeleton className="w-1/3" />
          <Skeleton className="mt-3 h-16" />
          <Skeleton className="mt-3 w-4/5" />
        </Card>
      )}
      {points.length >= 2 && (
        <Card data-testid="results-chart">
          <CardHead title="Umumiy ball" right={<span className="text-ds-sm text-ds-ink2">{MAX_TOTAL} dan</span>} />
          <ScoreChart points={points} max={MAX_TOTAL} />
          <p className="mt-1.5 text-ds-sm">{growthLine(points, lastGrade)}</p>
        </Card>
      )}
      {list.length > 0 && (
        <Card flush data-testid="results-tests">
          <List>
            {[...list].reverse().map((t) => (
              <TestRow key={t.id} t={t} />
            ))}
          </List>
        </Card>
      )}
      <Attempts />
      {empty && (
        <Card>
          <EmptyState
            title="Hali natija yoʻq"
            text="Ustoz sinov natijasini eʼlon qilganda shu yerda chiqadi. Oʻsishingiz ham shu yerda koʻrinadi."
            action={
              <Button variant="sec" onClick={() => navigate(R.essays)}>
                Esse yuborish
              </Button>
            }
          />
        </Card>
      )}
    </Page>
  );
}
