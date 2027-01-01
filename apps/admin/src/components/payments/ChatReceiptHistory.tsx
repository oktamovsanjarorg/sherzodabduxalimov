import { type ChatReceiptView, formatMoney, formatWhen, monthTitle } from "@onatili/shared";
import { Button, Card } from "@onatili/ui";
import { ConfirmButton } from "../ui";
import { Receipt } from "./Receipt";
import { RECEIPT_THUMB } from "./ChatReceiptRow";
import { useReceiptBack } from "./useChatReceipts";

/** Cheklar tarixi: botdan kelganlari. Yozilganini bekor qilsa ham, «chek emas»ni qaytarsa ham chek yana kutayotganlarga oʻtadi */
export function ChatReceiptHistory({ list }: { list: ChatReceiptView[] }) {
  if (!list.length) return null;
  return (
    <Card flush className="mb-3" aria-label="Botga yuborilgan cheklar">
      <h2 className="px-4 pb-2 pt-3.5 text-ds-h2 font-[650]">Botga yuborilgan</h2>
      <ul className="grid lg:grid-cols-2">
        {list.map((r) => (
          <HistoryRow key={r.id} r={r} />
        ))}
      </ul>
    </Card>
  );
}

function HistoryRow({ r }: { r: ChatReceiptView }) {
  const back = useReceiptBack(r.id);
  return (
    <li className="flex gap-3.5 border-t border-ds-line px-4 py-3.5">
      <Receipt id={r.id} bot photos={r.photos} className={RECEIPT_THUMB} />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="break-words font-[650] leading-[1.3]">{r.from.name}</p>
        {r.from.note && <p className="break-words text-ds-sm text-ds-ink2">{r.from.note}</p>}
        <p className="text-ds-sm text-ds-ink2">{formatWhen(Date.parse(r.sentAt))}</p>
        {r.payments.map((p) => (
          <p key={`${p.name}${p.month}`} className="mt-1 break-words text-ds-sm">
            {p.name}, {monthTitle(p.month)}: <b className="whitespace-nowrap">{formatMoney(p.amountUzs)}</b>
          </p>
        ))}
        {r.reviewedBy && (
          <p className="mt-1 break-words text-ds-sm text-ds-ink2">
            {r.status === "ACCEPTED" ? "Yozdi" : "«Chek emas» dedi"}: {r.reviewedBy}
          </p>
        )}
        <div className="mt-auto pt-2.5">
          {r.status === "ACCEPTED" ? (
            <ConfirmButton
              label="Bekor qilinsinmi?"
              title="Toʻlovni bekor qilish"
              className="min-h-ds-tap text-ds-sm font-semibold text-ds-pen"
              onConfirm={() => back.mutate("undo")}
            >
              Bekor qilish
            </ConfirmButton>
          ) : (
            <Button size="sm" variant="sec" disabled={back.isPending} onClick={() => back.mutate("restore")}>
              Qaytarish
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}
