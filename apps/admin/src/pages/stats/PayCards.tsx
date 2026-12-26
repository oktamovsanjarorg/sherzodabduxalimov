import { formatMoney, formatSum, incomePartsLine, mln, otherMonthsLine, rangeMonths, type PaymentInsights as Insights } from "@onatili/shared";
import { Card, CardHead, cx, List, Row } from "@onatili/ui";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { LinkRow } from "../../components/LinkRow";
import { ShortList } from "../../components/ShortList";
import { R } from "../../lib/routes";
import { Legend, MONEY, type Part, Split } from "./MoneyChart";

const Right = ({ children }: { children: string }) => <span className="flex-none text-ds-sm text-ds-ink2">{children}</span>;
const Small = ({ children }: { children: string }) => <p className="text-ds-sm text-ds-ink2">{children}</p>;

/** Bitta karta: qancha toʻlandi (foizi bilan), qancha qoldi, oy oxirigacha qancha boʻladi */
export function PaidCard({ d, className }: { d: Insights; className?: string }) {
  const { expectedUzs, collectedUzs, plannedCollectedUzs, percent } = d.total;
  const o = d.offline;
  const oneMonth = d.whole && rangeMonths(d.range).length === 1;
  const lines = [incomePartsLine(d.income), otherMonthsLine(d.income, oneMonth ? undefined : "Bu davrda")].filter((x) => x !== null);
  // Qarz tanlangan davrdan oldingi oylarniki ham boʻlishi mumkin: «6 dan 3,8» va «qoldi» qoʻshilganda mos kelmasa, sababi yozilsin
  const older = expectedUzs > 0 && o.debtUzs + o.waitingUzs > expectedUzs - plannedCollectedUzs;
  return (
    <Card flush className={className} data-testid="pay-total">
      <div className="flex flex-col gap-2 p-4">
        <CardHead title="Toʻlandi" className="!mb-0" right={percent !== null && <Right>{`${percent}%`}</Right>} />
        <p className="flex flex-wrap items-baseline gap-x-2">
          <b className="whitespace-nowrap text-[24px] font-bold leading-tight">{formatMoney(collectedUzs)}</b>
          {expectedUzs > 0 && <span className="whitespace-nowrap text-ds-sm text-ds-ink2">{formatSum(expectedUzs)} dan</span>}
        </p>
        {percent !== null && (
          <div
            role="progressbar"
            aria-label="Toʻlandi"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="h-2.5 rounded-full bg-ds-track"
          >
            <i className={cx("block h-full rounded-full", MONEY.got)} style={{ width: `${percent}%` }} />
          </div>
        )}
        {lines.map((l) => (
          <Small key={l}>{l}</Small>
        ))}
      </div>
      <List className="border-t border-ds-line">
        <Row title="Qoldi" sub={older && o.debtUzs > 0 ? "Oldingi oylar qarzi ham shu yerda" : undefined} value={formatMoney(o.debtUzs)} />
        {o.waitingUzs > 0 && <Row title="Kutilmoqda" sub="Muddati endi kelgan, hali qarz emas" value={formatMoney(o.waitingUzs)} />}
        {d.forecast && <Row title="Prognoz, oy oxirigacha" value={formatMoney(d.forecast.endOfMonthUzs)} />}
      </List>
    </Card>
  );
}

interface State {
  filter: string;
  color: keyof typeof MONEY;
  title: string;
  n: number;
  sub?: string;
}

/** Holatlar tartibi — boʻlakli chiziq va qatorlar bir xil. Bosilsa Toʻlovlarda shu holatdagilar ochiladi */
function states({ offline: o }: Insights): State[] {
  const got = (s: keyof typeof o.byState) => (o.byState[s].collectedUzs ? `${formatMoney(o.byState[s].collectedUzs)} toʻlagan` : "");
  const left = (s: keyof typeof o.byState) => (o.byState[s].debtUzs ? `${formatSum(o.byState[s].debtUzs).replace(/\s/g, "\u00a0")}\u00a0qoldi` : "");
  const debt = o.byState.debtors.debtUzs;
  const all: State[] = [
    { filter: "PAID", color: "got", title: "Toʻlagan", n: o.paid, sub: got("paid") },
    { filter: "PARTIAL", color: "partial", title: "Qisman", n: o.partial, sub: [got("partial"), left("partial")].filter(Boolean).join(", ") },
    { filter: "WAITING", color: "waiting", title: "Kutilmoqda", n: o.waiting, sub: "Muddati endi kelgan, hali qarz emas" },
    { filter: "DEBTOR", color: "debtor", title: "Qarzdor", n: o.debtors, sub: debt ? `${formatMoney(debt)} qoldi` : "" },
    { filter: "FREE", color: "free", title: "Bepul", n: o.free },
    { filter: "NO_START", color: "spent", title: "Boshlagan sanasi yoʻq", n: o.noStart },
  ];
  // Uchta asosiysi doim turadi, qolgani oʻquvchisi boʻlsa
  return all.filter((s) => s.n > 0 || ["PAID", "DEBTOR"].includes(s.filter));
}

export function WhoPaid({ d, className }: { d: Insights; className?: string }) {
  if (!d.offline.students) return null;
  const list = states(d);
  return (
    <Card flush className={className} data-testid="pay-who">
      <div className="px-4 pb-2 pt-3.5">
        <CardHead title="Kim toʻlagan" right={<Right>{`${d.offline.students} oʻquvchi`}</Right>} />
        <Split label={list.map((s) => `${s.title} ${s.n} ta`).join(", ")} parts={list.map((s): Part => ({ color: s.color, value: s.n, text: String(s.n) }))} />
      </div>
      <List>
        {list.map((s) => (
          <LinkRow
            key={s.filter}
            to={R.paymentsOf({ filter: s.filter, month: d.month })}
            icon={<i aria-hidden="true" className={cx("size-3 rounded-[3px]", MONEY[s.color])} />}
            title={s.title}
            sub={s.sub || undefined}
            value={`${s.n} ta`}
          />
        ))}
      </List>
    </Card>
  );
}

/** Guruhlar: qancha tushdi va qancha qoldi. Bosilsa Toʻlovlarda shu guruh ochiladi, eslatish oʻsha yerda */
export function GroupBars({ d, className }: { d: Insights; className?: string }) {
  const { groups, collectedUzs, debtUzs } = d.offline;
  if (!groups.length) return null;
  const left = d.income.left;
  return (
    <Card flush className={className} data-testid="pay-groups">
      <div className="px-4 pb-1 pt-3.5">
        <CardHead title="Guruhlar" className="!mb-1" right={<Right>mln soʻmda</Right>} />
        <Legend
          items={[
            ["got", "Tushdi"],
            ["left", "Qoldi"],
          ]}
        />
      </div>
      <ShortList items={groups}>
        {(g) => (
          <li key={g.groupId} className="border-t border-ds-line first:border-t-0">
            <GroupBar g={g} month={d.month} />
          </li>
        )}
      </ShortList>
      <div className="flex flex-col gap-1.5 border-t border-ds-line px-4 py-3.5">
        <p className="flex flex-wrap items-baseline justify-between gap-x-3">
          Jami{" "}
          <b className="font-[650]">
            {mln(collectedUzs, 2)} tushdi, {mln(debtUzs, 2)} qoldi
          </b>
        </p>
        {/* Guruhlar yigʻindisi «Toʻlandi»dan kam boʻlsa, farqi shu */}
        {left.amountUzs > 0 && <Small>{`Hozir guruhda yoʻq ${left.students} oʻquvchi toʻlagan ${formatMoney(left.amountUzs)} bunga kirmaydi`}</Small>}
      </div>
    </Card>
  );
}

function GroupBar({ g, month }: { g: Insights["offline"]["groups"][number]; month: string }) {
  const [got, debt] = [mln(g.collectedUzs, 2), mln(g.debtUzs, 2)];
  return (
    <Link
      to={R.paymentsOf({ group: g.groupId, month, filter: g.debtors ? "DEBTOR" : g.partial ? "PARTIAL" : "ALL" })}
      className="flex items-center gap-3 px-4 py-2.5"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="font-[550] leading-[1.3] [overflow-wrap:anywhere]">{g.name}</span>
        <Split
          label={`${got} mln tushdi, ${debt} mln qoldi`}
          empty={g.waiting ? "Muddati endi kelgan" : "Hali toʻlov yoʻq"}
          parts={[
            { color: "got", value: g.collectedUzs, text: got },
            { color: "left", value: g.debtUzs, text: debt },
          ]}
        />
      </span>
      <ChevronRight size={18} aria-hidden="true" className="flex-none text-ds-faint" />
    </Link>
  );
}

/** Online obunalar: faqat shu davrda obuna boʻlgan boʻlsa */
export function OnlineCard({ d, className }: { d: Insights; className?: string }) {
  const { due, renewed, lapsed, collectedUzs, pendingReceipts, pendingUzs } = d.online;
  if (!due && !collectedUzs && !pendingReceipts) return null;
  return (
    <Card flush className={className} data-testid="pay-online">
      <CardHead title="Online obunalar" className="!mb-1 px-4 pt-3.5" />
      <List>
        <Row title="Tushgan pul" value={formatMoney(collectedUzs)} />
        {due > 0 && <Row title="Muddati tugaydi" sub={`${renewed} tasi uzaytirdi, ${lapsed} tasi uzaytirmadi`} value={`${due} ta`} />}
        {pendingReceipts > 0 && (
          <LinkRow to={`${R.payments}?tab=PENDING`} title="Tekshirilmagan chek" sub={formatMoney(pendingUzs)} value={`${pendingReceipts} ta`} />
        )}
      </List>
    </Card>
  );
}
