import { attentionLine, formatScore, isThisMonth, statsLines, statsMissing, tashkentToday, type TeacherStats } from "@onatili/shared";
import { Card, CardHead, cx, Progress } from "@onatili/ui";
import { LinkRow } from "../../components/LinkRow";
import { ShortList } from "../../components/ShortList";
import { R } from "../../lib/routes";
import { Levels } from "./charts";
import { IncomeCard } from "./IncomeCard";
import { WeeksCard } from "./TrendCards";

const toStudent = (id: string | null) => (id ? R.student(id) : R.students);

const COLUMN = "contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4";

/** Maʼlumoti yoʻq karta chizilmaydi: hammasi pastda bitta gapda (`statsMissing`) */
export function StatsOverview({ s, query }: { s: TeacherStats; query: string }) {
  const today = tashkentToday();
  const missing = statsMissing(s, today);
  const groups = s.attendance.byGroup.filter((g) => g.rate !== null);
  const right = s.attention.length + s.tests.weakTopics.length + s.top.length > 0;
  return (
    <>
      {/* Telefonda bitta ustun, `order` tartibida. Kompyuterda ikki ustun: chapda sonlar, oʻngda oʻquvchilar */}
      <div className={cx("flex flex-col gap-3 lg:grid lg:items-start lg:gap-4", right && "lg:grid-cols-2")}>
        <div className={COLUMN}>
          <Summary s={s} />
          {groups.length > 0 && (
            <Meters title="Guruhlar davomati" className="order-3" rows={groups.map((g) => ({ id: g.groupId, label: g.name, value: g.rate ?? 0 }))} />
          )}
          {s.mocks.attempts > 0 && <Exams mocks={s.mocks} />}
        </div>
        {right && (
          <div className={COLUMN}>
            {s.attention.length > 0 && <Attention rows={s.attention} />}
            {s.tests.weakTopics.length > 0 && (
              <Meters
                title="Qiyin mavzular"
                hint="Toʻgʻri javoblar ulushi"
                className="order-4"
                rows={s.tests.weakTopics.map((t) => ({ id: t.topicId, label: t.title, value: t.correctPercent }))}
              />
            )}
            {s.top.length > 0 && <Top rows={s.top} />}
          </div>
        )}
      </div>
      {missing && <p className="px-1.5 text-ds-sm text-ds-ink2">{missing}</p>}
      <WeeksCard weeks={s.weeks} last8={isThisMonth(s.range, today)} />
      {s.income && <IncomeCard income={s.income} range={s.range} query={query} />}
    </>
  );
}

function Summary({ s }: { s: TeacherStats }) {
  return (
    <Card data-testid="stats-summary" className="order-1">
      <dl className="flex flex-col gap-3">
        {statsLines(s).map((l) => (
          <div key={l.label} className="flex items-baseline justify-between gap-4">
            <dt className="flex-none text-ds-ink2">{l.label}</dt>
            <dd className="text-right font-[650]">{l.value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function Attention({ rows }: { rows: TeacherStats["attention"] }) {
  return (
    <Card flush className="order-2">
      <CardHead title="Eʼtibor kerak" className="mb-0 px-4 pt-3.5" right={<span className="text-ds-sm text-ds-ink2">{rows.length} ta</span>} />
      <ShortList items={rows}>{(x) => <LinkRow key={x.userId} to={toStudent(x.studentId)} title={x.name} sub={attentionLine(x)} />}</ShortList>
    </Card>
  );
}

function Top({ rows }: { rows: TeacherStats["top"] }) {
  return (
    <Card flush className="order-6">
      <CardHead title="Eng yaxshi natijalar" className="mb-0 px-4 pt-3.5" />
      <ShortList items={rows}>
        {(t) => (
          <LinkRow
            key={t.userId}
            to={toStudent(t.studentId)}
            title={t.name}
            sub={[t.group, `${t.tests} ta test`].filter(Boolean).join(", ")}
            value={`${t.avgPercent}%`}
          />
        )}
      </ShortList>
    </Card>
  );
}

function Exams({ mocks }: { mocks: TeacherStats["mocks"] }) {
  return (
    <Card className="order-5">
      <CardHead title="Sinov natijalari" />
      <p className="mb-3 text-ds-sm text-ds-ink2">
        {mocks.avgTotal !== null && (
          <>
            Oʻrtacha <b className="font-[650] text-ds-ink">{formatScore(mocks.avgTotal)}</b> / 75,{" "}
          </>
        )}
        {mocks.attempts} ta sinov
      </p>
      <Levels levels={mocks.levels} />
    </Card>
  );
}

interface MeterRow {
  id: string;
  label: string;
  value: number;
}

function Meters({ title, hint, className, rows }: { title: string; hint?: string; className: string; rows: MeterRow[] }) {
  return (
    <Card flush className={className}>
      <CardHead title={title} className="px-4 pt-4" right={hint && <span className="text-ds-sm text-ds-ink2">{hint}</span>} />
      <ShortList items={rows} className="flex flex-col gap-3.5 px-4 pb-4">
        {(r) => <Meter key={r.id} label={r.label} value={r.value} />}
      </ShortList>
    </Card>
  );
}

function Meter({ label, value }: { label: string; value: number }) {
  return (
    <li>
      <p className="mb-1.5 flex items-baseline justify-between gap-3">
        <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
        <b className="flex-none font-[650]">{value}%</b>
      </p>
      <Progress value={value / 100} label={label} />
    </li>
  );
}
