import { attemptTone, attemptVerdict, correctLine, formatDuration, formatScore, showsPoints, type AttemptResult, type AttemptTone } from "@onatili/shared";
import { Card, Note } from "@onatili/ui";

const TONE: Record<AttemptTone, string> = { high: "text-ds-brand-ink", mid: "text-ds-siyoh", low: "text-ds-pen" };

/** Natija xulosasi: kichik foizli doira, yonida nechta toʻgʻri, xulosa, test nomi va vaqti */
export function ResultSummary({ result }: { result: AttemptResult }) {
  const m = result.milliy;
  // Milliy sertifikat: umumiy ball 75 ballik shkalada (esse tekshirilmaguncha test qismi)
  const total = m ? (m.total ?? m.test.scaled) : null;
  const ring = total === null ? result.percent : (total / 75) * 100;
  const verdict = attemptVerdict(result.percent);
  const line = m ? (m.level?.label ?? "Daraja yozma ish tekshirilgach chiqadi") : (correctLine(result.questions) ?? verdict);
  const spent = formatDuration(Math.max(0, Math.round((new Date(result.finishedAt).getTime() - new Date(result.startedAt).getTime()) / 1000)));

  return (
    <Card data-testid="result-summary">
      <div className="flex items-center gap-4">
        <ScoreRing
          percent={ring}
          className={TONE[attemptTone(ring, result.percent)]}
          label={total === null ? `${result.percent}%` : formatScore(total)}
          sub={m ? "/ 75" : undefined}
        />
        <div className="min-w-0 flex-1">
          <p className="text-[18px] font-[650] leading-tight">{line}</p>
          {!m && line !== verdict && <p className="mt-1">{verdict}</p>}
          {showsPoints(result) && (
            <p className="mt-1">
              Ball: {formatScore(result.score)} / {formatScore(result.maxScore)}
            </p>
          )}
          <p className="mt-1 break-words text-ds-sm text-ds-ink2">{spent ? `${result.testTitle}, ${spent}` : result.testTitle}</p>
        </div>
      </div>
      {result.status === "EXPIRED" && (
        <Note tone="bad" className="mt-3">
          Vaqt tugadi
        </Note>
      )}
      {result.pendingPoints > 0 && (
        <Note tone="ok" className="mt-3">
          Esse ({formatScore(result.pendingPoints)} ball) ustoz tomonidan tekshirilmoqda. Yakuniy natija bot orqali yuboriladi.
        </Note>
      )}
    </Card>
  );
}

function ScoreRing({ percent, className, label, sub }: { percent: number; className: string; label: string; sub?: string }) {
  const r = 28;
  const c = 2 * Math.PI * r;
  return (
    <div role="img" aria-label={sub ? `${label} ${sub}` : label} className={`relative size-[68px] flex-none ${className}`}>
      <svg viewBox="0 0 64 64" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" className="stroke-ds-track" />
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          strokeWidth="6"
          strokeLinecap={percent > 0 ? "round" : "butt"}
          stroke="currentColor"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(100, Math.max(0, percent)) / 100)}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="text-[15px] font-bold">{label}</span>
        {sub && <span className="mt-0.5 text-[11px] font-semibold text-ds-ink2">{sub}</span>}
      </span>
    </div>
  );
}
