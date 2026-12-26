import { formatCard, formatSum, type BillingCard, type MyPayment, type PaidPeriod, type PayStatusText, reasonText, tashkentToday } from "@onatili/shared";
import { Button, Card, CardHead, List, Note, Row, Tag } from "@onatili/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock } from "lucide-react";
import { useState, type ReactNode } from "react";
import { api, ApiError } from "../../lib/api";
import { copyText } from "../../lib/clipboard";
import { dayMonth, dayWord, ymdOfIso } from "../../lib/dates";
import { confirmDialog } from "../../lib/telegram";

export const sendError = (e: unknown) =>
  e instanceof ApiError ? e.message : (e as Error | null)?.message || "Yuborib boʻlmadi. Internetni tekshirib, qayta urinib koʻring.";

/** Rangli eslatma: birinchi qator qalin, ostida izoh */
export function PayNote({ tone, title, sub, ...rest }: { tone: "bad" | "warn"; title: string; sub?: string | null; "data-testid"?: string }) {
  return (
    <Note tone={tone} className="!rounded-ds-card !px-[18px] !py-4" data-tone={tone} {...rest}>
      <p className="text-ds-base font-[650]">{title}</p>
      {sub && <p className="mt-0.5">{sub}</p>}
    </Note>
  );
}

/** Sahifa tepasidagi javob: qancha toʻlash kerak (qizil, muhlat ichida sariq) yoki qachongacha toʻlangan (yashil) */
export function PayStatus({ status }: { status: PayStatusText }) {
  const { tone, title, sub } = status;
  if (tone === "bad" || tone === "warn") return <PayNote tone={tone} title={title} sub={sub} data-testid="pay-status" />;
  return (
    <Card role="status" className="flex items-center gap-3" data-testid="pay-status" data-tone={tone}>
      {tone === "ok" && <CheckCircle2 size={26} className="flex-none text-ds-brand-ink" aria-hidden="true" />}
      <div className="min-w-0">
        <p className={`text-ds-h2 font-[650] ${tone === "ok" ? "text-ds-brand-ink" : ""}`}>{title}</p>
        <p className="text-ds-sm text-ds-ink2">{sub}</p>
      </div>
    </Card>
  );
}

/** Ustoz kartasi: raqam va yonida «Nusxalash» (shrift ekran eniga qarab kichrayadi). 320 da tugma raqam ostiga tushadi */
export function TransferCard({ title, card, children }: { title: string; card: BillingCard; children?: ReactNode }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    await copyText(card.number);
    setDone(true);
    setTimeout(() => setDone(false), 1500);
  };
  return (
    <Card data-testid="pay-card">
      <CardHead title={title} className="!mb-1.5" />
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <p className="whitespace-nowrap font-ds-serif text-[20px] font-semibold tabular-nums min-[350px]:text-[min(4.9vw,22px)]">{formatCard(card.number)}</p>
        <Button size="sm" variant="sec" className="!px-3" onClick={() => void copy()}>
          {done ? "Nusxalandi" : "Nusxalash"}
        </Button>
      </div>
      <p className="mt-1.5 text-ds-sm font-semibold">{card.holder}</p>
      {card.note && <p className="mt-1 text-ds-sm text-ds-ink2">{card.note}</p>}
      {children}
    </Card>
  );
}

/** «bugun 14:05 da» yoki «16-dekabr, 14:05 da» */
function sentAt(iso: string) {
  const word = dayWord(ymdOfIso(iso), tashkentToday());
  const time = new Date(Date.parse(iso) + 5 * 3600_000).toISOString().slice(11, 16);
  return `${word}${/^\d/.test(word) ? "," : ""} ${time} da`;
}

/** Yuborilgan chek tekshirilishini kutyapti. Notoʻgʻri rasm yuborilgan boʻlsa bekor qilinadi */
export function PendingReceipt({ p, children }: { p: MyPayment; children: ReactNode }) {
  const qc = useQueryClient();
  const cancel = useMutation({
    mutationFn: () => api.cancelPayment(p.id),
    // Xato boʻlsa ham: chek shu orada tekshirilgan boʻlishi mumkin, holat yangilanadi
    onSettled: () => qc.invalidateQueries({ queryKey: ["billing"] }),
  });
  return (
    <Card data-testid="pay-pending">
      <div className="flex items-start gap-3" role="status">
        <span className="grid size-10 flex-none place-items-center rounded-full bg-ds-soft text-ds-brand-ink">
          <Clock size={20} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-ds-h2 font-[650]">Chekingiz tekshirilmoqda</p>
          <p className="mt-0.5 text-ds-sm text-ds-ink2">
            {formatSum(p.amountUzs)} soʻm, {sentAt(p.createdAt)} yuborildi. {children}
          </p>
        </div>
      </div>
      {cancel.isError && (
        <Note tone="bad" className="mt-3">
          {sendError(cancel.error)}
        </Note>
      )}
      <Button
        full
        variant="sec"
        className="mt-3"
        disabled={cancel.isPending}
        onClick={async () => {
          if (await confirmDialog("Yuborilgan chekni bekor qilasizmi? Keyin yangisini yuborishingiz mumkin.")) cancel.mutate();
        }}
      >
        Chekni bekor qilish
      </Button>
    </Card>
  );
}

/** Toʻlangan davrlar: qaysi kundan qaysi kungacha (oʻquvchi va ota-ona ilovasida bitta) */
export function Periods({ rows }: { rows: PaidPeriod[] }) {
  if (!rows.length) return null;
  return (
    <Card flush data-testid="pay-history">
      <CardHead title="Toʻlovlar tarixi" className="!mb-0 px-4 pb-1 pt-4" />
      <List>
        {rows.map((h) => (
          <Row
            key={h.start}
            title={
              // Tor ekranda «10-» va «dekabr» ikki qatorga ajralmasin
              <>
                <span className="whitespace-nowrap">{dayMonth(h.start)} –</span> <span className="whitespace-nowrap">{dayMonth(h.end)}</span>
              </>
            }
            sub={h.restUzs ? `Yana ${formatSum(h.restUzs)} soʻm qoldi` : `${dayMonth(h.paidOn)} kuni toʻlangan`}
            value={`${formatSum(h.amountUzs)} soʻm`}
          />
        ))}
      </List>
    </Card>
  );
}

/** Tekshirilgan cheklar: obuna va esse toʻlovlari. `mainName`: yagona tarif nomi, rad etilgan qatorda takrorlanmaydi */
export function CheckedPayments({ title, items, mainName }: { title: string; items: MyPayment[]; mainName?: string }) {
  if (!items.length) return null;
  const line = (p: MyPayment) => {
    const bad = p.status === "REJECTED";
    return [dayMonth(ymdOfIso(p.createdAt)), !(bad && p.planName === mainName) && p.planName, bad && reasonText(p.reviewNote)].filter(Boolean).join(", ");
  };
  return (
    <Card flush data-testid="pay-checked">
      <CardHead title={title} className="!mb-0 px-4 pb-1 pt-4" />
      <List>
        {items.map((p) => (
          <Row
            key={p.id}
            title={`${formatSum(p.amountUzs)} soʻm`}
            sub={line(p)}
            value={p.status === "REJECTED" ? <Tag tone="bad">Rad etilgan</Tag> : <Tag>Tasdiqlangan</Tag>}
          />
        ))}
      </List>
    </Card>
  );
}
