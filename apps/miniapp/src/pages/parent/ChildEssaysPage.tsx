import type { ChildEssay } from "@onatili/shared";
import { AiNote, Bands, Card, fmtScore, Score, TeacherNote } from "@onatili/ui";
import { AppLink } from "../../components/AppLink";
import { dayWord, ymdOfIso } from "../../lib/dates";
import { P } from "../../lib/routes";
import { ChildSubPage, EmptyCard } from "./ChildSubPage";
import { essayBands } from "./childText";

/** Bitta yozma ish. Ustoz bahosi siyohda: ball, 12 band, izoh. AI taxmini faqat matnda (qalamda), ball boʻlib koʻrinmaydi */
function EssayItem({ essay, today }: { essay: ChildEssay; today: string }) {
  const when = dayWord(ymdOfIso(essay.date), today);
  const notes = essay.bands.filter((b) => b.comment);
  const ai = essay.source === "ai";
  return (
    <Card data-testid="child-essay-item" data-source={essay.source}>
      <div className="mb-2 flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <p className="font-[550] leading-[1.3]">{essay.title}</p>
          <p className="text-ds-sm text-ds-ink2">
            {essay.kind === "test" ? "Sinov yozma ishi" : "Esse"}, {when}
          </p>
        </div>
        {!ai && <Score value={essay.score} max={essay.max} />}
      </div>
      {ai ? (
        <AiNote>
          Taxminiy ball {fmtScore(essay.score)} / {fmtScore(essay.max)}. Ustoz hali baholamagan: yakuniy bahoni ustoz qoʻyadi.
        </AiNote>
      ) : (
        <>
          <Bands bands={essayBands(essay)} showKey />
          {essay.comment && (
            <TeacherNote who="Ustoz" when={when} className="mt-3">
              {essay.comment}
            </TeacherNote>
          )}
          {notes.length > 0 && (
            <details className="mt-3 text-ds-sm">
              <summary className="flex min-h-ds-tap cursor-pointer items-center font-semibold text-ds-brand-ink">Bandlar boʻyicha izohlar</summary>
              <ul className="flex flex-col gap-2">
                {notes.map((b) => (
                  <li key={b.label}>
                    <span className="font-semibold">
                      {b.label}: {fmtScore(b.score)} / {fmtScore(b.max)}
                    </span>
                    <span className="block text-ds-ink2">{b.comment}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {essay.resultId && (
            <p className="mt-2">
              <AppLink to={P.test(essay.resultId)}>Sinov natijasini ochish</AppLink>
            </p>
          )}
        </>
      )}
    </Card>
  );
}

/** Farzandning yozma ishlari: eng yangisi birinchi */
export function ChildEssaysPage() {
  return (
    <ChildSubPage title="Yozma ishlar" testId="child-essays">
      {(d, today) =>
        d.essays.length ? (
          d.essays.map((e) => <EssayItem key={`${e.kind}-${e.id}`} essay={e} today={today} />)
        ) : (
          <EmptyCard>Hali esse yoʻq. Farzandingiz esse yozib, ustoz baholagach, ball va izohi shu yerda chiqadi.</EmptyCard>
        )
      }
    </ChildSubPage>
  );
}
