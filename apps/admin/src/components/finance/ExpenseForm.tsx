import {
  currentMonth,
  EXPENSE_GROUP_LABELS,
  EXPENSE_GROUPS,
  expenseDayIn,
  type ExpenseForm as Input,
  expenseGroup,
  type ExpenseRow,
  formatDay,
  formatMoney,
  GROUP_CATEGORY,
  tashkentToday,
} from "@onatili/shared";
import { Button, Chips, DateField, Input as TextInput, Sheet, Switch } from "@onatili/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { errMsg } from "../../lib/api";
import { financeApi } from "../../lib/finance-api";
import { useToast } from "../../lib/toast";
import { AmountField, digitsOf, Hint, Label } from "../payments/pay-fields";
import { ConfirmButton } from "../ui";

const GROUPS = EXPENSE_GROUPS.map((value) => ({ value, label: EXPENSE_GROUP_LABELS[value] }));

/** Xarajat yozish yoki oʻzgartirish. Har oylik xarajat bir marta yoziladi, keyingi oylarda oʻzi chiqadi */
export function ExpenseForm({ row, onClose }: { row?: ExpenseRow; onClose: () => void }) {
  const today = tashkentToday();
  const toast = useToast();
  const qc = useQueryClient();
  // Oyna kaliti: tugma ikki marta bosilsa ham xarajat bir marta yoziladi
  const [key] = useState(() => crypto.randomUUID());
  const running = !!row?.repeats && !row.until;
  const [group, setGroup] = useState(row ? expenseGroup(row.category) : "HELPERS");
  const [amount, setAmount] = useState(row ? Math.round(row.amount) : 0);
  const [repeats, setRepeats] = useState(row?.repeats ?? true);
  // Har oylik eski yozuv shu oydan oʻzgaradi, shuning uchun shu oydagi kuni turadi
  const [date, setDate] = useState(row ? (running ? expenseDayIn({ date: row.since }, currentMonth()) : row.repeats ? row.since : row.date) : today);
  const [note, setNote] = useState(row?.note ?? "");
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["finance"] });
    void qc.invalidateQueries({ queryKey: ["stats"] });
  };
  const save = useMutation({
    mutationFn: () => {
      const category = row && expenseGroup(row.category) === group ? row.category : GROUP_CATEGORY[group];
      const b: Input = { date, category, amount, currency: "UZS", note: note.trim() || null, repeats };
      return row ? financeApi.update(row.id, b) : financeApi.add({ ...b, key });
    },
    onSuccess: () => {
      toast(date > today ? `Yozildi. ${formatDay(date, { today })} kuni ayiriladi` : "Yozildi");
      refresh();
      onClose();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <Sheet open onClose={onClose} title={row ? "Xarajatni oʻzgartirish" : "Xarajat qoʻshish"}>
      <Chips label="Nima uchun" className="!flex-wrap" options={GROUPS} value={group} onChange={setGroup} />
      <AmountField value={amount} placeholder="800 000" onChange={(v) => setAmount(Number(digitsOf(v)))}>
        {amount > 0 && amount < 1000 ? <Hint bad>Summa juda kichik: toʻliq yozing</Hint> : null}
      </AmountField>
      <Switch
        label="Har oy takrorlanadi"
        checked={repeats}
        onChange={setRepeats}
        result={repeats ? `Har oy ${Number(date.slice(8))}-kuni oʻzi ayiriladi` : "Faqat bir marta ayiriladi"}
      />
      <DateField inline markToday label={repeats ? "Birinchi kuni" : "Sana"} value={date} onChange={setDate} />
      <label className="flex flex-col gap-1.5">
        <Label>Izoh (ixtiyoriy)</Label>
        <TextInput value={note} maxLength={300} placeholder="Masalan: kunduzgi xona" onChange={(e) => setNote(e.target.value)} />
      </label>
      {running && row.since.slice(0, 7) < currentMonth() && (
        <p className="text-ds-sm text-ds-ink2">Oʻzgarish shu oydan boshlanadi, oldingi oylar oʻzgarmaydi</p>
      )}
      <Button full disabled={save.isPending || amount < 1000} onClick={() => save.mutate()}>
        {amount ? `${formatMoney(amount)} saqlash` : "Summani yozing"}
      </Button>
      {row && <Remove row={row} running={running} onDone={() => (refresh(), onClose())} />}
    </Sheet>
  );
}

function Remove({ row, running, onDone }: { row: ExpenseRow; running: boolean; onDone: () => void }) {
  const toast = useToast();
  const fail = (e: Error) => toast(errMsg(e), "error");
  const resume = useMutation({ mutationFn: () => financeApi.stop(row.id, true), onSuccess: () => (toast("Yana har oy ayiriladi"), onDone()), onError: fail });
  const stop = useMutation({
    mutationFn: () => financeApi.stop(row.id, false),
    onSuccess: () => (toast("Toʻxtatildi. Oldingi oylar qoladi", "ok", { label: "Qaytarish", onClick: () => resume.mutate() }), onDone()),
    onError: fail,
  });
  const drop = useMutation({ mutationFn: () => financeApi.drop(row.id), onSuccess: () => (toast("Oʻchirildi"), onDone()), onError: fail });
  return (
    <div className="flex flex-col items-center gap-1">
      {running && (
        <Button full variant="sec" disabled={stop.isPending} onClick={() => stop.mutate()}>
          Toʻxtatish
        </Button>
      )}
      {row.repeats && row.until && (
        <Button full variant="sec" disabled={resume.isPending} onClick={() => resume.mutate()}>
          Yana davom ettirish
        </Button>
      )}
      <ConfirmButton
        label={row.repeats ? "Hamma oydan oʻchsinmi?" : "Oʻchsinmi?"}
        className="min-h-ds-tap px-4 text-ds-sm font-semibold text-ds-pen"
        onConfirm={() => drop.mutate()}
      >
        Oʻchirish
      </ConfirmButton>
    </div>
  );
}
