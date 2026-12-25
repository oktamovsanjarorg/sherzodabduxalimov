import { RASCH_MIN_SAMPLE, formatScore, type MilliyBreakdown } from "@onatili/shared";
import { Card } from "@onatili/ui";

/** Baholash mezonlari hujjati bo'yicha: test qismi va yozma ish 75 ballik shkalada, umumiy ball ularning o'rtachasi */
export function MilliyCard({ m }: { m: MilliyBreakdown }) {
  const calibration = m.test.calibrated
    ? `${m.test.sampleSize} ta natija asosida`
    : `savollar qiyinligi ${RASCH_MIN_SAMPLE} ta natijadan keyin hisobga olinadi (hozir ${m.test.sampleSize} ta)`;
  return (
    <Card className="divide-y divide-ds-line !py-1.5" data-testid="milliy">
      <Row
        label="Test qismi (Rasch modeli)"
        value={`${formatScore(m.test.scaled)} / 75`}
        hint={`${m.test.total} tadan ${m.test.correct} tasi toʻgʻri, ${calibration}`}
      />
      {m.test.calibrated && <Row label="Qobiliyat (Rasch)" value={`θ ${formatScore(m.test.theta)}`} />}
      {m.essayPending ? (
        <Row label="Yozma ish (esse)" value="tekshirilmoqda" hint="Ustoz baholagach bot orqali xabar keladi" />
      ) : (
        m.essay && <Row label="Yozma ish (esse)" value={`${formatScore(m.essay.scaled)} / 75`} hint={`${formatScore(m.essay.score24)} / 24 ball`} />
      )}
      {m.total !== null && <Row label="Umumiy ball" value={`${formatScore(m.total)} / 75`} hint={m.essay ? "Ikki qismning oʻrtachasi" : undefined} />}
      {m.university && (
        <>
          <Row label="Oliygohga kirishda, 1-fan" value={formatScore(m.university.first)} hint="Mutaxassislik bloki, eng koʻpi 93" />
          <Row label="Oliygohga kirishda, 2-fan" value={formatScore(m.university.second)} hint="Mutaxassislik bloki, eng koʻpi 63" />
        </>
      )}
    </Card>
  );
}

function Row({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2.5">
      <span className="min-w-0">
        {label}
        {hint && <span className="block text-ds-xs text-ds-ink2">{hint}</span>}
      </span>
      <span className="flex-none font-[650]">{value}</span>
    </div>
  );
}
