import { formatMoney, incomePartsLine, leftLine, monthTitle, otherMonthsLine } from "@onatili/shared";
import { Card, cx, Note, Skeleton } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { api, errMsg } from "../../lib/api";
import { usePendingReceipts } from "./PendingReceipts";
import { useChatReceipts } from "./useChatReceipts";
import { ALL_GROUPS } from "./useLedger";

const NUM = "font-ds-serif text-[24px] font-semibold leading-tight";

/** Shu oy uchun toʻlangan pul; kompyuterda yonida qarzdorlar va kutayotgan cheklar soni (bosilsa cheklar ochiladi) */
export function LedgerTotals(p: { groupId: string; month: string; ready: boolean; debtors: number; open: boolean; onReceipts: () => void }) {
  const waiting = (usePendingReceipts().data?.length ?? 0) + (useChatReceipts().data?.length ?? 0);
  return (
    <div className="grid gap-3 lg:grid-cols-3 lg:gap-4">
      <IncomeCard month={p.month} groupId={p.groupId} />
      <Card className="hidden !py-3.5 lg:block">
        <p className="text-ds-sm text-ds-ink2">Qarzdorlar</p>
        {p.ready ? <p className={cx(NUM, p.debtors > 0 && "text-ds-pen")}>{p.debtors} ta</p> : <Skeleton className="mt-1 h-7 w-20" />}
      </Card>
      <Card flush className="hidden lg:block">
        <button
          type="button"
          disabled={!waiting}
          aria-expanded={p.open}
          onClick={p.onReceipts}
          className="flex size-full items-center justify-between px-4 py-3.5 text-left"
        >
          <span>
            <span className="block text-ds-sm text-ds-ink2">Chek kutmoqda</span>
            <span className={cx("block", NUM)}>{waiting} ta</span>
          </span>
          {waiting > 0 && <ChevronDown size={20} aria-hidden="true" className={cx("text-ds-brand-ink transition-transform", p.open && "rotate-180")} />}
        </button>
      </Card>
    </div>
  );
}

/** «Dekabr uchun»: noyabr puli dekabrda kiritilsa ham bu songa qoʻshilmaydi, tagida alohida yoziladi */
function IncomeCard({ month, groupId }: { month: string; groupId: string }) {
  const q = useQuery({
    queryKey: ["month-income", month, groupId],
    queryFn: () => api.monthIncome(month, groupId === ALL_GROUPS ? undefined : groupId),
  });
  if (!q.data) return q.isError ? <Note tone="bad">{errMsg(q.error)}</Note> : <Skeleton className="h-[62px] w-full lg:h-full lg:min-h-[78px]" />;
  const notes = [incomePartsLine(q.data), leftLine(q.data), otherMonthsLine(q.data)].filter(Boolean);
  return (
    <Card className="!py-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 lg:flex-col">
        <span className="text-ds-sm text-ds-ink2">{monthTitle(month)} uchun</span>
        <span className={cx("whitespace-nowrap", NUM)}>{formatMoney(q.data.totalUzs)}</span>
      </div>
      {notes.map((t) => (
        <p key={t} className="mt-1 text-ds-sm text-ds-ink2">
          {t}
        </p>
      ))}
    </Card>
  );
}
