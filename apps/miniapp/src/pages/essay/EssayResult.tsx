import { ESSAY_RUBRIC, formatMoney, formatWhen, type EssayReviewView, type MyEssayDetail } from "@onatili/shared";
import { AiNote, Bands, Button, Card, CardHead, Hero, Note, Score, Tag, TeacherNote, fmtScore } from "@onatili/ui";
import { VoiceNote } from "../../components/VoiceNote";
import { MarkedText } from "../../components/Marked";

const when = (r: EssayReviewView) => formatWhen(Date.parse(r.createdAt)).toLowerCase();

/** Bandlar bo'yicha ball: zaif band qizil, izoh siyoh (ustoz) yoki qalamda (AI) */
function Criteria({ r, ai }: { r: EssayReviewView; ai: boolean }) {
  if (!r.criteria.length) return null;
  return (
    <Card data-testid="essay-criteria">
      <CardHead title="Bandlar boʻyicha" />
      <ul className="flex flex-col">
        {r.criteria.map((c) => (
          <li key={c.key} className="border-t border-ds-line py-2.5 first:border-t-0 first:pt-0">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-ds-sm">{c.label}</span>
              <span className={`flex-none font-[650] ${c.score / c.max <= 0.25 ? "text-ds-pen" : ""}`}>
                {fmtScore(c.score)} <span className="font-normal text-ds-ink2">/ {fmtScore(c.max)}</span>
              </span>
            </div>
            {c.comment &&
              (ai ? (
                <AiNote label={null} className="mt-1 text-ds-sm">
                  {c.comment}
                </AiNote>
              ) : (
                <TeacherNote who="" className="mt-1">
                  {c.comment}
                </TeacherNote>
              ))}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Tips({ r }: { r: EssayReviewView }) {
  if (!r.tips?.length) return null;
  return (
    <Card data-testid="essay-tips">
      <CardHead title={`Keyingi esse uchun ${r.tips.length} maslahat`} />
      <ol className="flex flex-col gap-3 text-ds-sm">
        {r.tips.map((t, i) => (
          <li key={i}>
            {t.focus && <b>{ESSAY_RUBRIC.find((c) => c.key === t.focus)?.label ?? t.focus}. </b>}
            {t.text}
            {t.example && (
              <AiNote label="Namuna" className="mt-1.5">
                {t.example}
              </AiNote>
            )}
          </li>
        ))}
      </ol>
    </Card>
  );
}

function Mistakes({ r }: { r: EssayReviewView }) {
  if (!r.mistakes.length) return null;
  return (
    <Card>
      <CardHead title="Topilgan xatolar" />
      <ul className="flex flex-col gap-2 text-ds-sm">
        {r.mistakes.map((m, i) => (
          <li key={i}>
            <span className="text-ds-pen line-through">{m.wrong}</span> → <b className="text-ds-brand-ink">{m.right}</b>
            {m.note && <span className="block text-ds-xs text-ds-ink2">{m.note}</span>}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** AI taxmini ustoz bahosidan qancha farq qilishi: o'quvchi AI'ga ko'r-ko'rona ishonmasin */
function Diff({ ai, teacher }: { ai: EssayReviewView; teacher: EssayReviewView }) {
  const d = Math.round((teacher.totalScore - ai.totalScore) * 10) / 10;
  return (
    <Card data-testid="essay-diff">
      <CardHead title="AI taxmini bilan farq" />
      <div className="flex items-center gap-3">
        <Score value={ai.totalScore} max={ai.maxScore} ai size="lg" />
        <p className="text-ds-sm text-ds-ink2">
          {d === 0 ? "Ustoz bahosi AI taxminiga teng chiqdi." : `Ustoz ${fmtScore(Math.abs(d))} ball ${d > 0 ? "koʻp" : "kam"} qoʻydi.`}
        </p>
      </div>
    </Card>
  );
}

function TeacherHero({ r }: { r: EssayReviewView }) {
  return (
    <Hero data-testid="essay-score" data-source="TEACHER">
      <div className="flex items-baseline justify-between gap-2">
        <Score value={r.totalScore} max={r.maxScore} size="xl" />
        <span className="text-ds-sm text-ds-on-deep">Ustoz bahosi</span>
      </div>
      <Bands bands={bandsOf(r)} size="wide" showKey />
    </Hero>
  );
}

const bandsOf = (r: EssayReviewView) => r.criteria.map((c) => ({ score: c.score, max: c.max, group: ESSAY_RUBRIC.find((x) => x.key === c.key)?.group ?? "" }));

function AiCard({ r }: { r: EssayReviewView }) {
  return (
    <Card data-testid="essay-score" data-source="AI">
      <div className="flex items-start justify-between gap-2">
        <Score value={r.totalScore} max={r.maxScore} ai size="xl" />
        <Tag tone="ai">AI taxmini</Tag>
      </div>
      <Bands bands={bandsOf(r)} ai size="wide" showKey className="mt-3" />
      {r.feedback && (
        <AiNote label={null} className="mt-3">
          {r.feedback}
        </AiNote>
      )}
    </Card>
  );
}

/** Natija (maket ilova-06): ustoz bahosi siyohda va toʻq blokda, AI taxmini qalamda va kartada */
export function EssayResult({ e, teacherPrice, onToTeacher }: { e: MyEssayDetail; teacherPrice: number | null; onToTeacher: () => void }) {
  const ai = e.reviews.find((r) => r.source === "AI");
  const teacher = e.reviews.find((r) => r.source === "TEACHER");
  const main = teacher ?? ai;
  if (!main) return null;
  return (
    <>
      {main.special && (
        <Note tone="bad">
          {main.special.label}: rasmiy mezon boʻyicha esse tekshirilmaydi va {fmtScore(main.totalScore)} ball bilan baholanadi.
        </Note>
      )}
      {teacher ? <TeacherHero r={teacher} /> : <AiCard r={main} />}
      {teacher && (teacher.feedback || e.voice) && (
        <Card className="flex flex-col gap-3">
          {teacher.feedback && (
            <TeacherNote who={teacher.reviewer ?? "Ustoz"} when={when(teacher)}>
              {teacher.feedback}
            </TeacherNote>
          )}
          {e.voice && <VoiceNote voice={e.voice} />}
        </Card>
      )}
      {teacher && ai && <Diff ai={ai} teacher={teacher} />}
      {!teacher && teacherPrice && (
        <Button full variant="sec" onClick={onToTeacher}>
          Aniq baho uchun ustozga yuborish, {formatMoney(teacherPrice)}
        </Button>
      )}
      <Tips r={main} />
      <Criteria r={main} ai={!teacher} />
      <Mistakes r={main} />
      {e.mode === "TEACHER" && e.text && !!e.annotations?.text.length && (
        <Card className="text-ds-sm">
          <MarkedText text={e.text} marks={e.annotations.text} />
        </Card>
      )}
    </>
  );
}
