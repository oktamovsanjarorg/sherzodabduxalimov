import { type ExternalTestDetail, formatScore, isOpenQuestion, MILLIY_LEVELS } from "@onatili/shared";
import { Card, CardHead, cx } from "@onatili/ui";
import type { ReactNode } from "react";
import { KeyNote } from "../ExternalKey";
import { questionsLabel, RaschCard } from "../ExternalMilliy";
import { Bars } from "./parts";
import { Results } from "./Results";

type Props = { t: ExternalTestDetail };

/** Sinov tahlili: natija, darajalar, boʻlimlar, savollar va oʻquvchilar roʻyxati */
export function Analysis({ t, onChanged }: Props & { onChanged: () => void }) {
  // Milliy sertifikat bahosi bor (skaner eksporti): daraja taqsimoti foizdan muhimroq
  const scaled = t.rows.map((r) => r.scaledScore).filter((x): x is number => x != null);
  const hasSections = t.stats.sections.length > 0;
  return (
    <>
      <KeyNote t={t} />
      <div className="grid gap-3 md:gap-4 lg:grid-cols-2">
        <Summary t={t} scaled={scaled} />
        <Spread t={t} milliy={scaled.length > 0} />
        {hasSections && <Sections t={t} />}
        <Hardest t={t} className={hasSections ? undefined : "lg:col-span-2"} />
      </div>
      <Questions t={t} />
      <RaschCard t={t} />
      <Results t={t} onChanged={onChanged} />
    </>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="text-ds-ink2">{label}</dt>
      <dd className="flex-none font-[650]">{children}</dd>
    </div>
  );
}

function Summary({ t, scaled }: Props & { scaled: number[] }) {
  const best = t.rows[0];
  return (
    <Card>
      <CardHead title="Natija" className="!mb-1" />
      <dl>
        {scaled.length > 0 && <Fact label="Oʻrtacha ball">{formatScore(Math.round((scaled.reduce((s, x) => s + x, 0) / scaled.length) * 10) / 10)} / 75</Fact>}
        <Fact label="Oʻrtacha toʻgʻri javob">{t.avgPercent != null ? `${formatScore(t.avgPercent)}%` : "—"}</Fact>
        {scaled.length > 0 ? (
          <Fact label="Sertifikat darajasiga yetgan">{t.rows.filter((r) => r.grade).length} ta</Fact>
        ) : (
          <Fact label="Eng yuqori natija">{best ? `${formatScore(best.percent)}%` : "—"}</Fact>
        )}
      </dl>
    </Card>
  );
}

/** Darajalar (milliy shkala) yoki foizlar boʻyicha nechta oʻquvchi */
function Spread({ t, milliy }: Props & { milliy: boolean }) {
  const levels = [...MILLIY_LEVELS.map((l) => l.code), null].map((code) => ({
    label: code ?? "Sertifikatsiz",
    value: t.rows.filter((r) => r.grade === code).length,
  }));
  return (
    <Card>
      <CardHead title={milliy ? "Darajalar" : "Foiz taqsimoti"} />
      <Bars items={milliy ? levels : t.stats.buckets.map((b) => ({ label: b.label, value: b.count }))} />
    </Card>
  );
}

function Sections({ t }: Props) {
  return (
    <Card>
      <CardHead title="Boʻlimlar boʻyicha oʻrtacha" />
      <ul className="space-y-2.5">
        {t.stats.sections.map((s, i) => (
          <li key={i}>
            <div className="mb-1 flex justify-between gap-3">
              <span>
                {s.title ?? `${i + 1}-boʻlim`}
                {s.title !== questionsLabel(s) && <span className="text-ds-ink2"> ({questionsLabel(s)})</span>}
              </span>
              <b className="font-[650]">{formatScore(s.avgPercent)}%</b>
            </div>
            <div className="h-2 overflow-hidden rounded bg-ds-track">
              <div className={cx("h-full rounded", s.avgPercent < 50 ? "bg-ds-pen" : "bg-ds-brand")} style={{ width: `${s.avgPercent}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Hardest({ t, className }: Props & { className?: string }) {
  const hard = [...t.stats.questions].sort((a, b) => a.correctPct - b.correctPct).slice(0, 8);
  return (
    <Card className={className}>
      <CardHead title="Eng koʻp xato qilingan savollar" />
      <Bars items={hard.map((x) => ({ label: `${x.q}-savol`, value: x.correctPct, suffix: "% toʻgʻri" }))} max={100} warn />
    </Card>
  );
}

function Questions({ t }: Props) {
  return (
    <Card>
      <CardHead title="Har savol: toʻgʻri javob ulushi" className="!mb-1" />
      <p className="mb-3 text-ds-sm text-ds-ink2">Qizil: yarmidan kami toʻgʻri yechgan. Shu savollar mavzusini darsda qayta koʻring</p>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(52px,1fr))] gap-1.5">
        {t.stats.questions.map((x) => (
          <div
            key={x.q}
            title={`${x.q}-savol: ${x.correctPct}% toʻgʻri, ${x.blankPct}% ${isOpenQuestion(x.q, t.questionCount) ? "toʻgʻri emas" : "boʻsh"}`}
            className={`rounded-md px-1 py-1.5 text-center text-xs ${x.correctPct < 50 ? "bg-red-100 text-red-700" : x.correctPct < 75 ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}
          >
            <p className="text-[10px] text-ink-4">{x.q}</p>
            <b>{Math.round(x.correctPct)}%</b>
          </div>
        ))}
      </div>
    </Card>
  );
}
