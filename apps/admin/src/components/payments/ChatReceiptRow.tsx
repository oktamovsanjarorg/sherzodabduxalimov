import { type ChatReceiptView, formatMoney, formatWhen, periodMonths } from "@onatili/shared";
import { Button, cx, DateField } from "@onatili/ui";
import { useMutation } from "@tanstack/react-query";
import { errMsg } from "../../lib/api";
import { receiptApi } from "../../lib/receipt-api";
import { useToast } from "../../lib/toast";
import { AmountField, Hint, Label } from "./pay-fields";
import { Receipt } from "./Receipt";
import { useReceiptBack, useReceiptRefresh } from "./useChatReceipts";
import { OTHER, OWN, rangeText, type ReceiptForm, useReceiptForm } from "./useReceiptForm";

export const RECEIPT_THUMB = "h-[186px] w-[136px] flex-none max-[359px]:h-[150px] max-[359px]:w-[104px]";

/** Ota-ona yoki oʻquvchi botga yuborgan chek (tolov-3): kim uchun, qaysi oy va summani ustoz belgilaydi */
export function ChatReceiptRow({ r }: { r: ChatReceiptView }) {
  const toast = useToast();
  const refresh = useReceiptRefresh();
  const f = useReceiptForm(r);
  const back = useReceiptBack(r.id);
  const accept = useMutation({
    mutationFn: () => receiptApi.accept(r.id, f.lines ?? []),
    onSuccess: ({ already }) => {
      if (already) toast("Bu chek allaqachon yozilgan");
      else toast(`${formatMoney(f.sum)} yozildi`, "ok", { label: "Qaytarish", onClick: () => back.mutate("undo") });
      refresh();
    },
    onError: (e) => (toast(errMsg(e), "error"), refresh()),
  });
  const dismiss = useMutation({
    mutationFn: () => receiptApi.dismiss(r.id),
    onSuccess: () => (toast("Roʻyxatdan olindi", "ok", { label: "Qaytarish", onClick: () => back.mutate("restore") }), refresh()),
    onError: (e) => (toast(errMsg(e), "error"), refresh()),
  });
  const busy = accept.isPending || dismiss.isPending || accept.isSuccess || dismiss.isSuccess;
  return (
    <li aria-label={`${r.from.name} yuborgan chek`} className="flex min-w-0 flex-col gap-3.5 border-t border-ds-line px-4 py-3.5">
      <div className="flex gap-3.5">
        <Receipt id={r.id} bot photos={r.photos} className={RECEIPT_THUMB} />
        <div className="min-w-0 flex-1">
          <p className="break-words font-[650] leading-[1.3]">{r.from.name}</p>
          {r.from.note && <p className="break-words text-ds-sm text-ds-ink2">{r.from.note}</p>}
          <p className="text-ds-sm text-ds-ink2">{formatWhen(Date.parse(r.sentAt))}, botga yuborgan</p>
          {r.text && <p className="mt-1 line-clamp-4 break-words text-ds-sm">«{r.text}»</p>}
        </div>
      </div>
      {r.students.length > 0 ? (
        <Fields f={f} />
      ) : (
        <p className="text-ds-sm text-ds-ink2">
          Guruhda oʻqiydigan farzandi topilmadi. Toʻlovni pastdagi roʻyxatdan «Toʻladi» bilan yozing, keyin bu rasmni olib tashlang.
        </p>
      )}
      <div className="mt-auto flex gap-2.5">
        {r.students.length > 0 && (
          <Button className="min-w-0 !flex-1 !px-2" disabled={busy || !f.lines} onClick={() => accept.mutate()}>
            Pul tushdi
          </Button>
        )}
        <Button variant="danger" className="max-[359px]:!px-3" disabled={busy} onClick={() => dismiss.mutate()}>
          {r.students.length > 0 ? "Bu chek emas" : "Olib tashlash"}
        </Button>
      </div>
    </li>
  );
}

function Fields({ f }: { f: ReceiptForm }) {
  return (
    <>
      <Choice label="Kim uchun" value={f.who} options={f.whoOptions} onChange={f.setWho} />
      {f.monthOptions.length > 0 && (
        <div className="flex flex-col gap-2">
          <Choice label="Qaysi oy" value={f.month} options={f.monthOptions} onChange={f.setMonth} />
          {f.month === OWN && new Set(f.picks.map((p) => p.due.start)).size > 1 && (
            <p className="text-ds-sm text-ds-ink2">{f.picks.map((p) => `${p.name}: ${rangeText(p.due)}`).join("; ")}</p>
          )}
          {f.month === OTHER && <DateField inline label="Qaysi kundan" value={f.start} onChange={f.setStart} />}
          {f.month === OTHER && f.picks[0] && <p className="text-ds-sm text-ds-ink2">{rangeText(f.picks[0].due)}</p>}
        </div>
      )}
      <div className="flex flex-col items-start gap-1.5 [&>label]:w-full">
        <AmountField value={f.sum} placeholder="Chekdagi summa" onChange={f.setAmount}>
          <AmountNote f={f} />
        </AmountField>
        {!f.sum && f.price && (
          <Button size="sm" variant="sec" onClick={() => f.setAmount(String(f.price))}>
            {f.month.startsWith("REST") ? "Qolgani" : "Oyligi"} {formatMoney(f.price)}
          </Button>
        )}
      </div>
    </>
  );
}

/** Pul qanday yozilishi: farzandlarga boʻlinishi, necha oyga, qancha qolishi */
function AmountNote({ f }: { f: ReceiptForm }) {
  if (!f.sum) return null;
  if (f.sum < 1000) return <Hint bad>Summa juda kichik: toʻliq yozing</Hint>;
  if (!f.picks.length) return null;
  if (!f.lines) return <Hint bad>Farzandlardan birining oylik narxi kiritilmagan, pulni boʻlib boʻlmaydi</Hint>;
  const [one] = f.lines;
  const months = one?.kind === "PERIOD" ? (periodMonths(one.start, one.end) ?? 1) : 1;
  const left = (f.price ?? 0) * months - f.sum;
  const notes = [
    f.picks.length > 1 && f.picks.map((p) => `${p.name}: ${formatMoney(f.lines?.find((l) => l.studentId === p.studentId)?.amountUzs ?? 0)}`).join(", "),
    months > 1 && one && `${months} oyga: ${rangeText(one)}`,
    f.price && left > 0 && `Qisman yoziladi, yana ${formatMoney(left)} qoladi`,
    f.price && left < 0 && `Narxidan ${formatMoney(-left)} koʻp: tekshiring`,
  ].filter(Boolean);
  return notes.map((t) => <Hint key={String(t)}>{t}</Hint>);
}

/** Hoshiyali tanlov tugmalari (tasdiqlangan rasmdagidek): tanlangani yashil hoshiyada */
function Choice(p: { label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  return (
    <div role="group" aria-label={p.label} className="flex flex-col gap-1.5">
      <Label>{p.label}</Label>
      <div className="flex flex-wrap gap-2">
        {p.options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={o.value === p.value}
            onClick={() => p.onChange(o.value)}
            className={cx(
              "min-h-ds-tap max-w-full break-words rounded-ds-ctl border-2 px-3.5 py-2 text-left text-[15px] font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-ds-brand-ink",
              o.value === p.value ? "border-ds-brand" : "border-ds-line",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
