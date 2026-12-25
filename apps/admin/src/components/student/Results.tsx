import { appUseLine, ESSAY_MAX_SCORE, ESSAY_STATUS_LABELS, type EssayStatusName, formatScore, type StudentAdvice, type StudentDetail } from "@onatili/shared";
import { Card, CardHead, List, Progress, Row, Skeleton, Tag } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { api, errMsg } from "../../lib/api";
import { R } from "../../lib/routes";
import { can } from "../../lib/session";
import { dayOf } from "./Overview";

/** Natijalar: qogʻoz sinovlar, zaif boʻlimlar, esselar va ilovadagi ishi */
export function StudentResults({ s }: { s: StudentDetail }) {
  return (
    <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4">
      <Sinovlar s={s} />
      <div className="flex min-w-0 flex-col gap-3">
        <WeakSections id={s.studentId} />
        <Essays s={s} />
        <InApp s={s} />
      </div>
    </div>
  );
}

const HEAD = "!mb-0 px-4 pb-1.5 pt-4";

function Sinovlar({ s }: { s: StudentDetail }) {
  const list = s.externalResults;
  if (!list.length)
    return (
      <Card>
        <CardHead title="Sinovlar" className="!mb-1" />
        <p className="text-ds-ink2">Hali sinov natijasi yoʻq</p>
      </Card>
    );
  return (
    <Card flush>
      <CardHead title="Sinovlar" className={HEAD} />
      <List>
        {list.map((x) => (
          <Row
            key={x.id}
            title={<span className="break-words">{x.title}</span>}
            sub={
              <>
                {x.takenAt && <span className="whitespace-nowrap">{dayOf(x.takenAt)}, </span>}
                {x.participants} kishidan <span className="whitespace-nowrap">{x.rank}-oʻrin</span>
              </>
            }
            value={
              <>
                {Math.round(x.percent)}%
                <span className="block text-ds-sm font-normal text-ds-ink2">
                  {x.correct} / {x.questionCount}
                </span>
              </>
            }
          />
        ))}
      </List>
    </Card>
  );
}

function WeakSections({ id }: { id: string }) {
  const q = useQuery({ queryKey: ["student-advisor", id], queryFn: () => api.studentAdvisor(id) });
  return (
    <Card>
      <CardHead title="Zaif boʻlimlar" className="!mb-1.5" />
      {q.isPending ? <Skeleton className="h-16 w-full" /> : q.isError ? <p className="text-ds-pen">{errMsg(q.error)}</p> : <Weak d={q.data} />}
    </Card>
  );
}

function Weak({ d }: { d: StudentAdvice }) {
  // Davomat, ota-ona va faollik haqidagilari «Umumiy» qatorlarida
  const tips = d.advice.filter((a) => a.area === "learning" || a.area === "essays");
  if (!d.weaknesses.length && !d.strengths.length) return <p className="text-ds-ink2">Hali natija kam: sinov, ilovadagi test yoki esse kerak</p>;
  return (
    <>
      {d.weaknesses.length ? <Bars list={d.weaknesses} low /> : <p className="text-ds-ink2">Zaif boʻlim yoʻq: hammasi 55% dan yuqori</p>}
      {tips.map((a) => (
        <p key={a.key} className="mt-2 text-ds-sm text-ds-ink2">
          {a.title}
        </p>
      ))}
      {(d.strengths.length > 0 || d.next.length > 0) && (
        <details className="mt-1">
          <summary className="flex min-h-ds-tap cursor-pointer items-center font-semibold text-ds-brand-ink">Kuchli boʻlimlar va keyingi qadam</summary>
          <Bars list={d.strengths} />
          <ul className="mt-1 text-[15px]">
            {d.next.map((n) => (
              <li key={n.label} className="break-words py-1.5">
                {n.to ? (
                  <Link to={n.to} className="font-semibold text-ds-brand-ink">
                    {n.label}
                  </Link>
                ) : (
                  n.label
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

const Bars = ({ list, low }: { list: StudentAdvice["weaknesses"]; low?: boolean }) => (
  <ul>
    {list.map((w) => (
      <li key={`${w.from}:${w.label}`} className="py-1.5">
        <p className="mb-1.5 flex justify-between gap-3">
          <span className="min-w-0 break-words">{w.label}</span>
          <b className="font-[650]">{w.percent}%</b>
        </p>
        <Progress value={w.percent / 100} low={low} label={w.label} />
      </li>
    ))}
  </ul>
);

function Essays({ s }: { s: StudentDetail }) {
  const navigate = useNavigate();
  const list = s.stats.essays;
  if (!list.length)
    return (
      <Card>
        <CardHead title="Esselar" className="!mb-1" />
        <p className="text-ds-ink2">Hali esse yozmagan</p>
      </Card>
    );
  const openable = can("ESSAYS");
  return (
    <Card flush>
      <CardHead title="Esselar" className={HEAD} />
      <List>
        {list.map((e) => (
          <Row
            key={e.id}
            title={<span className="line-clamp-3 break-words">{e.prompt}</span>}
            sub={`${dayOf(e.createdAt)}${e.mode === "AI" ? ", AI tekshiruvi" : ""}`}
            value={e.score === null ? <EssayTag e={e} /> : `${formatScore(e.score)} / ${ESSAY_MAX_SCORE}`}
            {...(openable ? { chevron: true, onClick: () => navigate(R.grade("essay", e.id)) } : {})}
          />
        ))}
      </List>
    </Card>
  );
}

function EssayTag({ e }: { e: StudentDetail["stats"]["essays"][number] }) {
  if (e.status === "SUBMITTED") return <Tag tone="warn">Baholanmagan</Tag>;
  const label = ESSAY_STATUS_LABELS[e.status as EssayStatusName] ?? e.status;
  return <Tag tone={e.status === "AI_FAILED" ? "bad" : "mute"}>{label}</Tag>;
}

function InApp({ s }: { s: StudentDetail }) {
  const { recentAttempts } = s.stats;
  return (
    <Card flush={recentAttempts.length > 0}>
      <div className={recentAttempts.length ? "px-4 pb-2 pt-4" : undefined}>
        <CardHead title="Ilovada" className="!mb-1" />
        <p className="text-ds-ink2">{appUseLine(s.stats)}</p>
      </div>
      {recentAttempts.length > 0 && (
        <List>
          {recentAttempts.map((a) => (
            <Row
              key={a.id}
              title={<span className="break-words">{a.title}</span>}
              sub={`${dayOf(a.finishedAt)}${a.type === "MOCK" ? ", sinov" : ""}`}
              value={`${a.percent}%`}
            />
          ))}
        </List>
      )}
    </Card>
  );
}
