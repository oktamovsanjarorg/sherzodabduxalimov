import {
  type DateRange,
  type ExpenseSum,
  formatMoney,
  formatSum,
  isThisMonth,
  monthLabel,
  type MonthIncome,
  monthPart,
  netLines,
  otherMonthsLine,
  rangeTitle,
  tashkentToday,
  type TeacherStats,
} from "@onatili/shared";
import { Card, CardHead, cx, List, Note, Row } from "@onatili/ui";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ExpensesSheet } from "../../components/finance/ExpensesSheet";
import { LinkRow } from "../../components/LinkRow";
import { monthTitleOf } from "../../components/MonthNav";
import { R } from "../../lib/routes";
import { Columns, SERIES } from "./charts";

type Income = NonNullable<TeacherStats["income"]>;

const PARTS = [
  { name: "Guruhlar (oylik)", color: SERIES[0], of: (m: MonthIncome) => m.groupsUzs },
  { name: "Online obuna", color: SERIES[1], of: (m: MonthIncome) => m.onlineUzs },
  { name: "Esse tekshiruvi", color: SERIES[2], of: (m: MonthIncome) => m.essaysUzs },
];
const shortMonth = (m: string) => monthLabel(m).split(" ")[0].toLowerCase();

/** Faqat toʻlovlarni koʻra oladiganlarga. Oylik toʻlov qaysi oy uchun boʻlsa, oʻsha oyga qoʻshiladi; xarajat faqat egaga */
export function IncomeCard({ income, range, query }: { income: Income; range: DateRange; query: string }) {
  const today = tashkentToday();
  const now = isThisMonth(range, today);
  const spent = income.expenses;
  const bars = income.months.map((m, i) => {
    // Oxirgi 6 oyda oldingi oylar toʻliq, davr tanlansa birinchi va oxirgi oyning faqat davrga tushgan qismi
    const part = income.last6 && i < income.months.length - 1 ? null : monthPart(range, m.month);
    return { m, title: part ? rangeTitle(part, today) : monthTitleOf(m.month), expenses: spent?.months[i] ?? null };
  });
  const whole = { m: income.total, title: rangeTitle(range, today), expenses: spent?.total ?? null };
  return (
    <Card flush data-testid="stats-income">
      <div className="p-4">
        <CardHead title="Daromad" right={<span className="text-ds-sm text-ds-ink2">{income.last6 ? "Oxirgi 6 oy" : "Tanlangan davr"}</span>} />
        <Columns
          series={PARTS}
          data={bars.map(({ m, title }) => ({ key: m.month, label: shortMonth(m.month), title, values: PARTS.map((p) => p.of(m)) }))}
          format={(n) => `${formatSum(n)} soʻm`}
          rest={income.last6 ? bars.length - 1 : null}
          detail={(i) => <Detail {...((i === null ? null : bars[i]) ?? whole)} when={i === null && bars.length > 1 ? "Bu davrda" : undefined} />}
        />
        {income.feeMissing > 0 && (
          <Note className="mt-3">{income.feeMissing} ta oʻquvchining guruhida oylik narx yozilmagan, shuning uchun daromad toʻliq koʻrinmaydi.</Note>
        )}
      </div>
      <Links income={income} period={now ? monthTitleOf(income.total.month) : whole.title} query={query} />
    </Card>
  );
}

/** Tushum qismlari, xarajat yozilgan boʻlsa ayirmalar va «Qoʻlingizda qoldi»; yozilmagan boʻlsa faqat «Jami» */
function Detail({ m, title, expenses, when }: { m: MonthIncome; title: string; expenses: ExpenseSum[] | null; when?: string }) {
  const lines = netLines(m.totalUzs, expenses);
  const other = otherMonthsLine(m, when);
  return (
    <div data-testid="income-detail" className="mb-3 rounded-ds-ctl bg-ds-soft px-3 py-2.5 text-ds-sm">
      <p className="font-[650] first-letter:uppercase">{title}</p>
      {PARTS.map((p) => (
        <p key={p.name} className="mt-1 flex items-center gap-1.5 text-ds-ink2">
          <span aria-hidden="true" className="size-2.5 flex-none rounded-sm" style={{ background: p.color }} />
          {p.name}: <b className="whitespace-nowrap text-ds-ink">{formatMoney(p.of(m))}</b>
        </p>
      ))}
      {lines ? (
        <dl>
          {lines.map((l) => (
            <div
              key={l.label}
              className={cx(
                "mt-1.5 flex items-baseline justify-between gap-3",
                l.kind !== "minus" && "border-t border-ds-line pt-2",
                l.kind === "minus" && "text-ds-pen",
                l.kind === "net" && "text-ds-base font-bold max-[359px]:text-ds-sm",
              )}
            >
              <dt>{l.label}</dt>
              <dd className="flex-none whitespace-nowrap font-[650]">{l.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-1 text-ds-ink2">
          Jami: <b className="whitespace-nowrap text-ds-ink">{formatMoney(m.totalUzs)}</b>
        </p>
      )}
      {other && <p className="mt-1.5 text-ds-xs text-ds-ink2">{other}</p>}
    </div>
  );
}

function Links({ income, period, query }: { income: Income; period: string; query: string }) {
  const [params] = useSearchParams();
  const [open, setOpen] = useState(false);
  const toPay = new URLSearchParams(params);
  toPay.set("tab", "pay");
  const spent = (income.expenses?.total ?? []).reduce((t, x) => t + x.amountUzs, 0);
  return (
    <List className="border-t border-ds-line">
      <LinkRow to={`${R.stats}?${toPay}`} title="Toʻlovlar tahlili" sub="Kim toʻlamadi, prognoz, AI xulosa" />
      {income.offlineDebtors > 0 && (
        <LinkRow to={R.payments} title="Qarzdorlar" sub={period} value={<span className="text-ds-pen">{income.offlineDebtors} ta</span>} />
      )}
      {income.partials.students > 0 && (
        <LinkRow
          to={`${R.payments}?filter=PARTIAL`}
          title="Qisman toʻlaganlar"
          sub={income.partials.restUzs ? `Yana ${formatSum(income.partials.restUzs)} soʻm qoldi` : "Oyning bir qismini toʻlagan"}
          value={<span className="text-ds-gold">{income.partials.students} ta</span>}
        />
      )}
      {income.expenses && (
        <Row
          chevron
          onClick={() => setOpen(true)}
          title={spent ? "Xarajatlar" : "Xarajat qoʻshish"}
          sub={spent ? "Qoʻshish, oʻzgartirish, toʻxtatish" : "Yordamchi, sherik ustoz, ijara: ayirib, qoʻlingizda qolgani koʻrsatiladi"}
        />
      )}
      {open && <ExpensesSheet query={query} onClose={() => setOpen(false)} />}
    </List>
  );
}
