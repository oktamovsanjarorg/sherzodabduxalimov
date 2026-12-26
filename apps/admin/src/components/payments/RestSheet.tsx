import { dayWith, formatMoney, formatSum, monthTitle, type PartialMonth } from "@onatili/shared";
import { Button, DateField, Note, Segment, Sheet, Skeleton } from "@onatili/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api, errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";
import { useUndoToast } from "../../lib/undo";
import { ConfirmButton } from "../ui";
import { AmountField, digitsOf, Hint, Label } from "./pay-fields";
import { SheetTitle } from "./SheetTitle";
import { useRestKind } from "./useRestKind";

interface Props {
  studentId: string;
  /** Qaysi oydan ochilgan; berilmasa eng eskisi */
  month?: string;
  onClose: () => void;
  onDone: () => void;
}
type NextInfo = Awaited<ReturnType<typeof api.offlineNextPeriod>>;

/** «Qolgani»: qisman toʻlangan oyning qolgan puli. Oldingi pullar ham koʻrinadi, oxirgisini bekor qilsa boʻladi */
export function RestSheet(p: Props) {
  const info = useQuery({ queryKey: ["offline-next", p.studentId], queryFn: () => api.offlineNextPeriod(p.studentId), gcTime: 0 });
  const [picked, setPicked] = useState(p.month);
  const list = info.data?.partials ?? [];
  const x = list.find((m) => m.month === picked) ?? list[0];
  if (info.data && x) return <Form key={x.month} {...p} info={info.data} x={x} onPick={setPicked} />;
  return (
    <Sheet open onClose={p.onClose} title={<SheetTitle>Qolgan pul</SheetTitle>}>
      {info.isError ? <Note tone="bad">{errMsg(info.error)}</Note> : info.data ? <Note>Hamma oyi toʻliq toʻlangan</Note> : <Skeleton className="h-72 w-full" />}
    </Sheet>
  );
}

const METHODS = ["Naqd", "Kartaga"] as const;
type Method = (typeof METHODS)[number];

function Form({ studentId, info, x, onPick, onClose, onDone }: Props & { info: NextInfo; x: PartialMonth; onPick: (m: string) => void }) {
  const toast = useToast();
  const undoToast = useUndoToast();
  // Oyna kaliti: tugma ikki marta bosilsa ham pul bir marta yoziladi
  const [key] = useState(() => crypto.randomUUID());
  const [amount, setAmount] = useState(String(x.restUzs));
  const [method, setMethod] = useState<Method>("Naqd");
  const [paidOn, setPaidOn] = useState(info.today);
  const done = () => (onDone(), onClose());
  const sum = Number(amount || 0);
  // Ustoz hali «kutaman» demagan eski qoldiq boʻlsa, u holati ham qaytadi: aks holda eslatma bora boshlaydi
  const undo = async () => {
    await api.unmarkOffline(studentId, x.month);
    if (!x.confirmed) await api.setRestKind({ studentId, month: x.month, kind: "ASK" });
  };
  const save = useMutation({
    mutationFn: () => api.payRest({ studentId, month: x.month, amountUzs: sum, paidOn, note: method, key }),
    onSuccess: () => (undoToast("Yozildi", undo, onDone), done()),
    onError: (e) => toast(errMsg(e), "error"),
  });
  const kind = useRestKind(studentId, x, onDone);
  const close = (k: "WAIT" | "DISCOUNT") => kind.mutate(k, { onSuccess: onClose });
  const busy = save.isPending || kind.isPending;
  return (
    <Sheet open onClose={onClose} title={<SheetTitle sub={`${monthTitle(x.month)} uchun yana ${formatMoney(x.restUzs)} qoldi`}>{info.name}</SheetTitle>}>
      {info.partials.length > 1 && (
        <Segment
          label="Qaysi oy"
          value={x.month}
          onChange={onPick}
          options={info.partials.slice(0, 3).map((m) => ({ value: m.month, label: monthTitle(m.month).replace(/ \d{4}$/, "") }))}
        />
      )}
      <Money studentId={studentId} x={x} today={info.today} onDone={done} />
      <AmountField value={sum} placeholder={formatSum(x.restUzs)} onChange={(v) => setAmount(digitsOf(v))}>
        {sum > 0 && sum < 1000 ? (
          <Hint bad>Summa juda kichik: toʻliq yozing</Hint>
        ) : sum > 0 && sum < x.restUzs ? (
          <Hint>Yana {formatMoney(x.restUzs - sum)} qoladi</Hint>
        ) : sum > x.restUzs ? (
          <Hint>Qolganidan {formatMoney(sum - x.restUzs)} koʻp: tekshiring</Hint>
        ) : null}
      </AmountField>
      <div className="flex flex-col gap-1.5">
        <Label>Qanday toʻladi</Label>
        <Segment label="Qanday toʻladi" value={method} onChange={setMethod} options={METHODS.map((m) => ({ value: m, label: m }))} />
      </div>
      <DateField inline markToday label="Pul olingan kun" value={paidOn} max={info.today} onChange={setPaidOn} />
      <div className="flex flex-col gap-2">
        <Button full disabled={busy || sum < 1000 || !paidOn || paidOn > info.today} onClick={() => save.mutate()}>
          {sum ? `${formatMoney(sum)} qabul qilindi` : "Summani yozing"}
        </Button>
        {!x.confirmed && (
          <Button full variant="sec" disabled={busy} onClick={() => close("WAIT")}>
            Hali bermadi, kutaman
          </Button>
        )}
        <Button full variant="sec" disabled={busy} onClick={() => close("DISCOUNT")}>
          {x.confirmed ? "Qolgani chegirma" : "Chegirma edi"}
        </Button>
      </div>
      {!x.confirmed && <p className="text-center text-ds-sm text-ds-ink2">«Kutaman» desangiz, qarzga qoʻshiladi va eslatma yuborsa boʻladi</p>}
    </Sheet>
  );
}

/** Shu oy uchun olingan pullar. Xato yozilgani boʻlsa oxirgisi bekor qilinadi */
function Money({ studentId, x, today, onDone }: { studentId: string; x: PartialMonth; today: string; onDone: () => void }) {
  const toast = useToast();
  const undo = useMutation({
    mutationFn: () => api.unmarkOffline(studentId, x.month),
    onSuccess: () => (toast("Bekor qilindi"), onDone()),
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <ul className="rounded-ds-ctl bg-ds-soft px-3.5 py-1">
      {x.money.map((m, i) => (
        <li key={i} className="flex min-h-ds-tap items-center justify-between gap-3 border-t border-ds-line first:border-t-0">
          <span className="min-w-0">
            {formatMoney(m.amountUzs)}, {dayWith(m.paidOn, "", today)}
          </span>
          {i === x.money.length - 1 && (
            <ConfirmButton
              label="Oʻchsinmi?"
              title="Bu pulni bekor qilish"
              className="min-h-ds-tap flex-none text-ds-sm font-semibold text-ds-brand-ink"
              onConfirm={() => undo.mutate()}
            >
              Bekor qilish
            </ConfirmButton>
          )}
        </li>
      ))}
    </ul>
  );
}
