import { monthLabel, formatSum, otherMonthsLine, type TeacherStats } from "@onatili/shared";
import { Card, CardHead, List, Note } from "@onatili/ui";
import { LinkRow } from "../../components/LinkRow";
import { monthTitleOf } from "../../components/MonthNav";
import { R } from "../../lib/routes";
import { Columns, SERIES } from "./charts";

const shortMonth = (m: string) => monthLabel(m).split(" ")[0].toLowerCase();
const ddmm = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;

/** Oxirgi 8 hafta: oʻquvchilar ilovada nima qilgan. Hech narsa boʻlmasa chizilmaydi */
export function WeeksCard({ weeks }: { weeks: TeacherStats["weeks"] }) {
  if (!weeks.some((w) => w.lessons + w.tests + w.essays > 0)) return null;
  return (
    <Card>
      <CardHead title="Haftalik faollik" right={<span className="text-ds-sm text-ds-ink2">Oxirgi 8 hafta</span>} />
      <Columns
        series={[
          { name: "Koʻrilgan darslar", color: SERIES[0] },
          { name: "Ishlangan testlar", color: SERIES[1] },
          { name: "Esselar", color: SERIES[2] },
        ]}
        data={weeks.map((w) => ({
          key: w.start,
          label: ddmm(w.start),
          title: `${ddmm(w.start)} dan boshlangan hafta`,
          values: [w.lessons, w.tests, w.essays],
        }))}
        format={String}
      />
    </Card>
  );
}

/** Faqat toʻlovlarni koʻra oladiganlarga: oxirgi 6 oy. Oylik toʻlov qaysi oy uchun boʻlsa, oʻsha oyga qoʻshiladi */
export function IncomeCard({ income, month }: { income: NonNullable<TeacherStats["income"]>; month: string }) {
  return (
    <Card flush>
      <div className="p-4">
        <CardHead title="Daromad" right={<span className="text-ds-sm text-ds-ink2">Oxirgi 6 oy</span>} />
        <Columns
          series={[
            { name: "Guruhlar (oylik)", color: SERIES[0] },
            { name: "Online obuna", color: SERIES[1] },
            { name: "Esse tekshiruvi", color: SERIES[2] },
          ]}
          data={income.months.map((m) => ({
            key: m.month,
            label: shortMonth(m.month),
            title: monthTitleOf(m.month),
            values: [m.groupsUzs, m.onlineUzs, m.essaysUzs],
            note: otherMonthsLine(m),
          }))}
          format={(n) => `${formatSum(n)} soʻm`}
          total
        />
        {income.feeMissing > 0 && (
          <Note className="mt-3">{income.feeMissing} ta oʻquvchining guruhida oylik narx yozilmagan, shuning uchun daromad toʻliq koʻrinmaydi.</Note>
        )}
      </div>
      <List className="border-t border-ds-line">
        <LinkRow to={`${R.stats}?tab=pay`} title="Toʻlovlar tahlili" sub="Kim toʻlamadi, prognoz, AI xulosa" />
        {income.offlineDebtors > 0 && (
          <LinkRow to={R.payments} title="Qarzdorlar" sub={monthTitleOf(month)} value={<span className="text-ds-pen">{income.offlineDebtors} ta</span>} />
        )}
        {/* Eski serverda partials yoʻq */}
        {!!income.partials?.students && (
          <LinkRow
            to={`${R.payments}?filter=PARTIAL`}
            title="Qisman toʻlaganlar"
            sub={income.partials.restUzs ? `Yana ${formatSum(income.partials.restUzs)} soʻm qoldi` : "Oyning bir qismini toʻlagan"}
            value={<span className="text-ds-gold">{income.partials.students} ta</span>}
          />
        )}
      </List>
    </Card>
  );
}
