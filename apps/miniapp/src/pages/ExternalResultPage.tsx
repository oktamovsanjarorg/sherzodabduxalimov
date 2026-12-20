import { formatScore, milliyTotal, type MyExternalResultDetail } from "@onatili/shared";
import { Card, CardHead, ErrorState, fmtScore, Grade, Hero, PageHead, Progress, Skeleton, Tag } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { InnerPage } from "../components/InnerPage";
import { api } from "../lib/api";
import { dayMonth, ymdOfIso } from "../lib/dates";
import { ExternalEssay } from "./results/ExternalEssay";

/** Savol katagi: toʻgʻri — yashil, xato — qizil, boʻsh — kulrang (rangdan tashqari belgi ham bor) */
const CELL: Record<string, string> = {
  c: "bg-ds-soft text-ds-brand-ink",
  w: "bg-ds-pen-soft text-ds-pen-ink font-bold shadow-[inset_0_0_0_1.5px_rgb(var(--ds-pen))]",
  p: "bg-ds-gold-soft text-ds-gold-ink",
};
const cell = (a: string) => CELL[a] ?? "bg-ds-track text-ds-ink2";
const comma = (n: number, d: number) => n.toFixed(d).replace(".", ",");

/** Umumiy ball (Milliy sertifikat: test va yozma ishning oʻrtachasi) yoki oddiy test foizi */
function Total({ r }: { r: MyExternalResultDetail }) {
  const f = milliyTotal(r.testScore, r.essayScore);
  const rank = `${r.participants} kishidan ${r.rank}-oʻrin.`;
  if (r.testScore == null) {
    return (
      <Hero>
        <p className="text-ds-sm opacity-80">Natija</p>
        <p className="font-ds-serif text-[54px] font-semibold leading-none">{formatScore(r.percent)}%</p>
        <p>
          {r.correct} toʻgʻri, {r.wrong} xato, {r.blank} boʻsh. {rank}
        </p>
      </Hero>
    );
  }
  if (f.essay75 == null) {
    return (
      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-ds-sm text-ds-ink2">Test qismi</p>
            <p className="font-ds-serif text-[44px] font-semibold leading-none">
              {formatScore(r.testScore)}
              <span className="text-[20px] text-ds-ink2"> / 75</span>
            </p>
          </div>
          <Tag tone="warn">Yakuniy emas</Tag>
        </div>
        <p className="mt-2.5 text-ds-sm">Yozma ishingizni ustoz tekshirmoqda. Baholangach umumiy ball va daraja chiqadi.</p>
      </Card>
    );
  }
  return (
    <Hero data-testid="external-total">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-ds-sm opacity-80">Umumiy ball</p>
          <p className="font-ds-serif text-[54px] font-semibold leading-none">
            {f.scaledScore != null ? formatScore(f.scaledScore) : "—"}
            <span className="text-[22px] opacity-75"> / 75</span>
          </p>
        </div>
        {f.grade && <Grade value={f.grade} className="!h-14 !min-w-14 !text-[28px]" />}
      </div>
      <p>{rank}</p>
    </Hero>
  );
}

function Parts({ r }: { r: MyExternalResultDetail }) {
  const f = milliyTotal(r.testScore, r.essayScore);
  if (r.testScore == null || f.essay75 == null) return null;
  return (
    <Card>
      <div className="flex justify-between py-1.5">
        <span className="text-ds-ink2">Test qismi</span>
        <b>{formatScore(r.testScore)}</b>
      </div>
      <div className="flex justify-between py-1.5">
        <span className="text-ds-ink2">Yozma ish (esse), {fmtScore(r.essayScore ?? 0)} / 24</span>
        <b>{formatScore(f.essay75)}</b>
      </div>
      <p className="mt-1 text-ds-xs text-ds-ink2">Umumiy ball: test va yozma ishning oʻrtachasi. Sertifikat 46 balldan beriladi.</p>
    </Card>
  );
}

function Sections({ r }: { r: MyExternalResultDetail }) {
  if (!r.sections.length) return null;
  const weak = r.sections.length > 1 ? Math.min(...r.sections.map((s) => s.percent)) : -1;
  return (
    <Card>
      <CardHead title="Boʻlimlar" />
      <div className="flex flex-col gap-3">
        {r.sections.map((s, i) => {
          const name = s.title ?? `${s.fromQ}–${s.toQ} savollar`;
          const low = s.percent === weak && s.percent < 60;
          return (
            <div key={i}>
              <div className="mb-1 flex justify-between gap-3 text-ds-sm">
                <span>{name}</span>
                <b className={low ? "text-ds-pen-ink" : undefined}>
                  {s.correct} / {s.max}
                </b>
              </div>
              <Progress value={s.max ? s.correct / s.max : 0} low={low} label={name} />
              {s.points != null && r.testScore != null && <p className="mt-0.5 text-ds-xs text-ds-ink2">{comma(s.points, 3)} ball</p>}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function Answers({ r }: { r: MyExternalResultDetail }) {
  return (
    <Card>
      <CardHead
        title="Har savol"
        right={
          <span className="text-ds-sm text-ds-ink2">
            {r.correct} toʻgʻri, {r.wrong} xato, {r.blank} boʻsh
          </span>
        }
      />
      <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-10">
        {[...r.answers].map((a, i) => (
          <span
            key={i}
            className={`grid h-9 place-items-center rounded-lg text-[13px] font-semibold ${cell(a)}`}
            aria-label={`${i + 1}-savol: ${a === "c" ? "toʻgʻri" : a === "w" ? "xato" : "boʻsh"}`}
          >
            {i + 1}
          </span>
        ))}
      </div>
      <p className="mt-2.5 text-ds-xs text-ds-ink2">Toʻgʻri — yashil, xato — qizil ramka, boʻsh — kulrang.</p>
    </Card>
  );
}

/** Qogʻozdagi sinov natijasi (maket ilova-08). Ota-ona ham shu sahifani ochadi */
export function ExternalResultPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ["external", id], queryFn: () => api.myExternal(id) });
  const r = q.data;
  const sub = r ? [r.subject, r.takenAt && dayMonth(ymdOfIso(r.takenAt))].filter(Boolean).join(", ") : undefined;
  return (
    <InnerPage back={() => navigate(-1)} testId="external-result">
      <PageHead title={r?.title ?? "Sinov natijasi"} sub={sub} />
      {q.isPending && (
        <Card aria-busy="true" aria-label="Yuklanmoqda">
          <Skeleton className="w-1/3" />
          <Skeleton className="mt-3 h-14" />
        </Card>
      )}
      {q.isError && <ErrorState title="Natija topilmadi" text="Internetni tekshirib, qayta urinib koʻring." onRetry={() => void q.refetch()} />}
      {r && (
        <>
          <Total r={r} />
          <Parts r={r} />
          <Sections r={r} />
          <Answers r={r} />
          <ExternalEssay r={r} />
        </>
      )}
    </InnerPage>
  );
}
