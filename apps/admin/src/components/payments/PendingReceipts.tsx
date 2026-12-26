import { formatMoney, formatWhen, type AdminPayment } from "@onatili/shared";
import { Button, Card, cx } from "@onatili/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, errMsg } from "../../lib/api";
import { fmtDate } from "../../lib/format";
import { useToast } from "../../lib/toast";
import { useUndoToast } from "../../lib/undo";
import { ChatReceiptRow } from "./ChatReceiptRow";
import { Receipt } from "./Receipt";
import { RejectModal } from "./RejectModal";
import { useChatReceipts } from "./useChatReceipts";
import { useLedgerRefresh } from "./useLedger";

export const usePendingReceipts = () => useQuery({ queryKey: ["payments", "PENDING"], queryFn: () => api.payments("PENDING"), refetchInterval: 15_000 });

/**
 * Tekshirilmagan cheklar: ilovadan yuborilgani (guruh oʻquvchisi va online obuna), eng eskisi birinchi. `bot`: botga yuborilgani ham
 * (faqat «Guruhlar»da: ular guruh oyligi). `className`: kompyuterda yigʻib qoʻyish uchun
 */
export function PendingReceipts({ className, bot = false }: { className?: string; bot?: boolean }) {
  const list = usePendingReceipts().data ?? [];
  const chat = useChatReceipts("PENDING", bot).data ?? [];
  const fromBot = bot ? chat : [];
  const count = list.length + fromBot.length;
  if (!count) return null;
  return (
    <Card flush className={className} aria-label="Tekshiriladigan cheklar">
      <h2 className="px-4 pb-2 pt-3.5 text-ds-h2 font-[650]">{count} ta chek kutmoqda</h2>
      <ul className="grid lg:grid-cols-2">
        {list.map((p) => (
          <ReceiptRow key={p.id} p={p} />
        ))}
        {fromBot.map((r) => (
          <ChatReceiptRow key={r.id} r={r} />
        ))}
      </ul>
    </Card>
  );
}

function kindText(p: AdminPayment) {
  if (p.plan) return `${p.plan.name}, ${p.plan.durationDays} kun`;
  return p.isGroupFee ? "Guruh toʻlovi" : `Esse tekshiruvi: ${p.essay?.prompt ?? ""}`;
}

const approvedText = (p: AdminPayment, endsAt: string | null) => {
  if (endsAt) return `Tasdiqlandi. Obuna ${fmtDate(endsAt)} gacha`;
  return p.isGroupFee ? "Tasdiqlandi. Toʻlov belgilandi" : "Tasdiqlandi. Esse ustoz navbatiga tushdi";
};

function ReceiptRow({ p }: { p: AdminPayment }) {
  const toast = useToast();
  const undoToast = useUndoToast();
  const qc = useQueryClient();
  const refreshLedger = useLedgerRefresh();
  const [rejecting, setRejecting] = useState(false);
  const done = () => {
    // Guruh oyligi cheki tasdiqlansa, oʻquvchi qarzdorlardan chiqadi va oy tushumi oshadi
    for (const key of ["payments", "subscriptions", "dashboard", "offline-ledger", "month-income"]) void qc.invalidateQueries({ queryKey: [key] });
    refreshLedger();
  };
  const approve = useMutation({
    mutationFn: () => api.approvePayment(p.id),
    onSuccess: (r) => (undoToast(approvedText(p, r.endsAt), () => api.undoPayment(p.id), done), done()),
    onError: (e) => toast(errMsg(e), "error"),
  });
  const thumb = "h-[186px] w-[136px] flex-none max-[359px]:h-[150px] max-[359px]:w-[104px]";
  return (
    <li className="flex gap-3.5 border-t border-ds-line px-4 py-3.5">
      {p.hasReceipt ? (
        <Receipt id={p.id} className={thumb} />
      ) : (
        <div className={cx("grid place-items-center rounded-ds-ctl border border-ds-line bg-ds-mute text-ds-xs text-ds-ink2", thumb)}>Rasm yoʻq</div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="break-words font-[650] leading-[1.3]">{p.student.name}</p>
        <p className="line-clamp-2 break-words text-ds-sm text-ds-ink2">{kindText(p)}</p>
        <p className="mt-1 text-[19px] font-bold leading-tight">{formatMoney(p.amountUzs)}</p>
        <p className="text-ds-sm text-ds-ink2">{formatWhen(new Date(p.createdAt).getTime())}</p>
        {p.payerNote && <p className="mt-1 break-words text-ds-sm">Izoh: {p.payerNote}</p>}
        {p.activeUntil && <p className="mt-1 text-ds-sm text-ds-ink2">Obunasi {fmtDate(p.activeUntil)} gacha bor, shundan uzayadi</p>}
        <div className="mt-auto flex flex-col gap-2 pt-2.5">
          <Button size="sm" full disabled={approve.isPending} onClick={() => approve.mutate()}>
            Pul tushdi
          </Button>
          <Button size="sm" full variant="danger" onClick={() => setRejecting(true)}>
            Rad etish
          </Button>
        </div>
      </div>
      {rejecting && <RejectModal p={p} onClose={() => setRejecting(false)} onDone={done} />}
    </li>
  );
}
