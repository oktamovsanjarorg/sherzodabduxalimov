import {
  dayWith,
  defaultPeriodEnd,
  formatMoney,
  formatSum,
  monthName,
  monthOfYmd,
  monthTitle,
  paidRows,
  paymentDoubts,
  periodEndFor,
  periodMonths,
  periodStartInMonth,
} from "@onatili/shared";
import { Button, DateField, Input, Note, Segment, Sheet, Skeleton } from "@onatili/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { AmountField, digitsOf, Hint, Label } from "./payments/pay-fields";
import { RestSheet } from "./payments/RestSheet";
import { SheetTitle } from "./payments/SheetTitle";
import { api, errMsg } from "../lib/api";
import { useToast } from "../lib/toast";
import { useUndoToast } from "../lib/undo";

interface Props {
  studentId: string;
  month?: string;
  onClose: () => void;
  onDone: () => void;
}

/**
 * Offline guruh to'lovini belgilash (panel-6): necha oyga, qancha, qanday va qachon olingani. Davr sanalari o'zi hisoblanadi
 * (o'quvchining o'z sanasidan, masalan 05.11 – 04.12), kerak bo'lsa «Sanani oʻzgartirish» bilan ochiladi.
 * Hamma joyda (To'lovlar, o'quvchi kartasi, qarzdorlar, Hammasi) shu bitta oyna ishlatiladi.
 */
export function PayDialog(p: Props) {
  const info = useQuery({ queryKey: ["offline-next", p.studentId], queryFn: () => api.offlineNextPeriod(p.studentId), gcTime: 0 });
  const [rest, setRest] = useState(false);
  if (rest) return <RestSheet studentId={p.studentId} onClose={p.onClose} onDone={p.onDone} />;
  if (info.data) return <Form {...p} info={info.data} onRest={() => setRest(true)} />;
  return (
    <Sheet open onClose={p.onClose} title={<SheetTitle>Toʻlov</SheetTitle>}>
      {info.isError ? <Note tone="bad">{errMsg(info.error)}</Note> : <Skeleton className="h-72 w-full" />}
    </Sheet>
  );
}

type NextInfo = Awaited<ReturnType<typeof api.offlineNextPeriod>>;
const METHODS = ["Naqd", "Kartaga", "Chegirma"] as const;
type Method = (typeof METHODS)[number];

/** Forma holati va hisobi: davr, summa va oylar soni bir-biriga bog'langan */
function usePayForm(info: NextInfo, month?: string) {
  // Kompyuter soati oldinda bo'lsa, server «kelajakdagi sana» deb rad etardi (2026-12-19): sana serverdan
  const today = info.today;
  const fee = info.feeUzs ?? 0;
  const [amount, setAmount] = useState(fee ? String(fee) : "");
  // Aniq oy qatoridan ochilgan bo'lsa, davr shu oyda boshlanadi: navbatdagi (kelajakdagi) davr indamay qo'yilib ketmasin
  const initial = month ? periodStartInMonth(month, info.nextPeriodStart, info.startedOn) : info.nextPeriodStart;
  const [start, setStart] = useState(initial);
  const [end, setEnd] = useState(defaultPeriodEnd(initial));
  const [paidOn, setPaidOn] = useState(today);
  const sum = Number(amount || 0);
  const months = start && end ? periodMonths(start, end) : null;
  // Necha oylik: davr boshidan n oy, summa oylik × n (summani keyin o'zgartirsa bo'ladi)
  const pickMonths = (n: number) => (setEnd(periodEndFor(start, n)), fee && setAmount(String(fee * n)));
  const pickStart = (d: string) => (setStart(d), setEnd(periodEndFor(d, months ?? 1)));
  // Summa oylikka karrali bo'lsa (masalan, 1 000 000 = 2 oy), davr ham shuncha oyga cho'ziladi
  const onAmount = (v: string) => {
    const digits = digitsOf(v);
    setAmount(digits);
    const n = fee ? Number(digits) / fee : 0;
    if (start && Number.isInteger(n) && n >= 1 && n <= 12) setEnd(periodEndFor(start, n));
  };
  const badRange = !!start && !!end && end < start;
  const tooSmall = sum > 0 && sum < 1000;
  const bad = !start || !end || !paidOn || badRange || paidOn > today || (!sum && !fee);
  // Shubhali joylar taqiqlanmaydi: saqlashdan oldin «Toʻgʻrimi?» deb soʻraladi
  const doubts = start && end ? paymentDoubts({ amountUzs: sum, start, end, today }) : [];
  // Oʻtgan oy uchun toʻlov: pul oʻsha oyda olingan boʻlishi mumkin, sana indamay «bugun» boʻlib ketmasin
  const pastMonth = !!start && monthOfYmd(start) < monthOfYmd(today) ? monthOfYmd(start) : null;
  return {
    today,
    fee,
    sum,
    start,
    end,
    paidOn,
    months,
    badRange,
    tooSmall,
    bad,
    doubts,
    pastMonth,
    ahead: start > today,
    setEnd,
    setPaidOn,
    pickMonths,
    pickStart,
    onAmount,
  };
}
type PayForm = ReturnType<typeof usePayForm>;

function Form({ studentId, info, month, onClose, onDone, onRest }: Props & { info: NextInfo; onRest: () => void }) {
  const toast = useToast();
  const undoToast = useUndoToast();
  const f = usePayForm(info, month);
  const [method, setMethod] = useState<Method>("Naqd");
  const [comment, setComment] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const save = useMutation({
    mutationFn: () =>
      api.markOffline({
        studentId,
        periodStart: f.start,
        periodEnd: f.end,
        paidOn: f.paidOn,
        amountUzs: f.sum || undefined,
        note: [method, comment?.trim()].filter(Boolean).join(", "),
        confirmed: f.doubts.length > 0 || undefined,
      }),
    onSuccess: (r) => {
      // Tahrir boʻlsa («created» emas) qaytarish oldingi toʻlovni oʻchirib yuborardi
      if (r.created) undoToast("Yozildi", () => api.unmarkOffline(studentId, monthOfYmd(f.start), true), onDone);
      else toast("Saqlandi");
      onDone();
      onClose();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  // Summa bo'sh qoldirilsa server oylik narxni yozadi: tugmada ham shu
  const total = f.sum || f.fee;
  if (asking)
    return <Confirm name={info.name} doubts={f.doubts} saving={save.isPending} onYes={() => save.mutate()} onBack={() => setAsking(false)} onClose={onClose} />;
  return (
    <Sheet open onClose={onClose} title={<SheetTitle sub={debtLine(info)}>{info.name}</SheetTitle>}>
      {info.partials.length > 0 && <OldRest info={info} onRest={onRest} />}
      <Period f={f} />
      <AmountField value={f.sum} placeholder={f.fee ? formatSum(f.fee) : "500 000"} onChange={f.onAmount}>
        <AmountHint f={f} discount={method === "Chegirma"} />
      </AmountField>
      <div className="flex flex-col gap-1.5">
        <Line label="Qanday toʻladi" action={comment === null ? "Izoh qoʻshish" : undefined} onAction={() => setComment("")} />
        <Segment label="Qanday toʻladi" value={method} onChange={setMethod} options={METHODS.map((m) => ({ value: m, label: m }))} />
        {comment !== null && (
          <Input
            autoFocus
            aria-label="Izoh"
            placeholder="Izoh, masalan: akasi olib keldi"
            value={comment}
            maxLength={280}
            onChange={(e) => setComment(e.target.value)}
          />
        )}
      </div>
      <PaidOn f={f} />
      <Button full disabled={save.isPending || f.bad} onClick={() => (f.doubts.length ? setAsking(true) : save.mutate())}>
        {total ? `${formatMoney(total)} qabul qilindi` : "Summani yozing"}
      </Button>
    </Sheet>
  );
}

/** Pul olingan kun. Oʻtgan oy uchun toʻlovda ajratib soʻraladi: noyabr puli noyabrda olingan boʻlishi mumkin */
function PaidOn({ f }: { f: PayForm }) {
  const field = <DateField inline markToday label="Pul olingan kun" value={f.paidOn} max={f.today} onChange={f.setPaidOn} />;
  if (!f.pastMonth)
    return (
      <div className="flex flex-col gap-1.5">
        {field}
        <p className="text-ds-sm text-ds-ink2">Oldinroq olgan boʻlsangiz, kunini oʻzgartiring</p>
      </div>
    );
  return (
    <div className="flex flex-col gap-2 rounded-ds-card bg-ds-gold-soft p-3.5">
      <p className="font-semibold text-ds-gold-ink">{monthTitle(f.pastMonth)} uchun pulni qachon oldingiz?</p>
      {field}
      {f.paidOn === f.today && (
        <p className="text-ds-sm text-ds-gold-ink">Hozir bugungi kun turibdi. Pulni {monthName(f.pastMonth)}da olgan boʻlsangiz, oʻsha kunni tanlang.</p>
      )}
    </div>
  );
}

/** «Toʻgʻrimi?»: juda kichik summa yoki juda uzoq davr. Taqiqlanmaydi, faqat bir marta soʻraladi */
function Confirm(p: { name: string; doubts: string[]; saving: boolean; onYes: () => void; onBack: () => void; onClose: () => void }) {
  return (
    <Sheet open onClose={p.onClose} title={<SheetTitle sub={p.name}>Toʻgʻrimi?</SheetTitle>}>
      <Note>
        <ul className="flex flex-col gap-1">
          {p.doubts.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      </Note>
      <div className="mt-1 flex flex-col gap-2">
        <Button full disabled={p.saving} onClick={p.onBack}>
          Tuzatish
        </Button>
        <Button full variant="sec" disabled={p.saving} onClick={p.onYes}>
          Ha, toʻgʻri
        </Button>
      </div>
    </Sheet>
  );
}

/** Oldingi oyning qolgani bor: pul oʻsha uchun boʻlsa, yangi oyga yozilib ketmasin */
function OldRest({ info, onRest }: { info: NextInfo; onRest: () => void }) {
  return (
    <Note>
      <p>{info.partials.map((x) => `${monthTitle(x.month)}dan ${formatMoney(x.restUzs)}`).join(", ")} qolgan.</p>
      <button type="button" onClick={onRest} className="-mb-2 min-h-ds-tap font-semibold text-ds-brand-ink">
        Qolganini yozish
      </button>
    </Note>
  );
}

function Line({ label, action, onAction, plain }: { label: string; action?: string; onAction: () => void; plain?: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3">
      {plain ? <span className="text-ds-sm text-ds-ink2">{label}</span> : <Label>{label}</Label>}
      {action && (
        <button type="button" onClick={onAction} className="-my-2.5 min-h-ds-tap text-ds-sm font-semibold text-ds-brand-ink">
          {action}
        </button>
      )}
    </div>
  );
}

/** Necha oyga: 1–3 oy. Sanalar tayyor, «Sanani oʻzgartirish» bosilsa ikki maydon ochiladi */
function Period({ f }: { f: PayForm }) {
  const [editing, setEditing] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <Label>Necha oyga toʻladi</Label>
      <Segment
        label="Necha oyga toʻladi"
        value={String(f.months ?? "")}
        onChange={(n) => f.pickMonths(Number(n))}
        options={[1, 2, 3].map((n) => ({ value: String(n), label: `${n} oy` }))}
      />
      {!editing && (
        <Line
          plain
          label={f.start && f.end ? `${dayWith(f.start, "", f.today)} – ${dayWith(f.end, "", f.today)}` : "Davr tanlanmagan"}
          action="Sanani oʻzgartirish"
          onAction={() => setEditing(true)}
        />
      )}
      {editing && (
        <div className="mt-1.5 flex flex-col gap-2.5">
          <DateField inline label="Qaysi kundan" value={f.start} onChange={f.pickStart} />
          <DateField inline label="Qaysi kungacha" value={f.end} min={f.start} onChange={f.setEnd} />
        </div>
      )}
      {f.badRange && <p className="text-ds-sm text-ds-pen">Davr oxiri boshidan oldin boʻlishi mumkin emas.</p>}
      {f.ahead && <Note>Bu davr hali boshlanmagan: {dayWith(f.start, "dan", f.today)}. Oldindan toʻlamagan boʻlsa, sanani oʻzgartiring.</Note>}
    </div>
  );
}

/** «Muddati 10-dekabrda tugagan, oyiga 350 000 soʻm» */
function debtLine(info: NextInfo): string {
  const { coveredUntil: end, startedOn, today, feeUzs } = info;
  const state = end
    ? end < today
      ? `Muddati ${dayWith(end, "da", today)} tugagan`
      : `${dayWith(end, "gacha", today)} toʻlagan`
    : startedOn
      ? `${dayWith(startedOn, "da", today)} boshlagan, hali toʻlamagan`
      : "Boshlagan sanasi yoʻq, davrini tekshiring";
  return `${state}${feeUzs ? `, oyiga ${formatMoney(feeUzs)}` : ""}`;
}

/** Summa oylikka mos kelmasa: xato summa yozilmasin. Mos kelsa hech narsa yozilmaydi (oylar soni yuqorida turibdi) */
function AmountHint({ f, discount }: { f: PayForm; discount: boolean }) {
  const { sum, fee, months } = f;
  if (f.tooSmall) return <Hint bad>Summa juda kichik: toʻliq yozing. Bepul oʻqisa, toʻlov kiritmang, narxini «Bepul» qiling.</Hint>;
  if (!sum || !fee) return null;
  const k = sum / fee;
  // Server ham aynan shu qoida bilan yozadi
  const rows = f.start && f.end && !f.badRange ? paidRows({ start: f.start, end: f.end, amountUzs: sum, feeUzs: fee, discount }) : [];
  const last = rows.at(-1);
  if (last?.rest === "DISCOUNT") return <Hint>Oylikdan kam: chegirma, qarz yozilmaydi</Hint>;
  if (last?.rest === "WAIT")
    return (
      <Hint>
        {monthTitle(monthOfYmd(last.start))} uchun yana {formatMoney((last.priceUzs ?? 0) - last.amountUzs)} qoladi. Kam oladigan boʻlsangiz, «Chegirma»ni
        tanlang.
      </Hint>
    );
  if (!Number.isInteger(k)) return <Hint>Oylikning {k.toFixed(1).replace(".", ",")} barobari</Hint>;
  return months !== k ? (
    <Hint>
      {k} oylik pul, lekin davr {months ? `${months} oy` : "boshqacha"}: tekshiring
    </Hint>
  ) : null;
}
