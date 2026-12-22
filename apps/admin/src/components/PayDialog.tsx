import { daysBetween, defaultPeriodEnd, formatSum, PAY_GRACE_DAYS, periodEndFor, periodMonths, periodStartInMonth, shortDate } from "@onatili/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useState } from "react";
import { Field, Modal, Spinner } from "./ui";
import { api, errMsg } from "../lib/api";
import { fmtYmd } from "../lib/format";
import { useToast } from "../lib/toast";

/**
 * Offline guruh to'lovini belgilash: qaysi davr uchun (o'quvchining o'z sanasidan, masalan 05.11 – 04.12)
 * va qachon to'lagani. To'lov davr boshidan keyin bo'lsa, kechikkan deb belgilanadi.
 * Hamma joyda (To'lovlar, o'quvchi kartasi, qarzdorlar, Hammasi) shu bitta oyna ishlatiladi.
 */
export function PayDialog({ studentId, month, onClose, onDone }: { studentId: string; month?: string; onClose: () => void; onDone: () => void }) {
  const info = useQuery({ queryKey: ["offline-next", studentId], queryFn: () => api.offlineNextPeriod(studentId), gcTime: 0 });
  return (
    <Modal title="Toʻlovni belgilash" onClose={onClose}>
      {info.isPending ? (
        <Spinner className="text-ink-4" />
      ) : info.isError ? (
        <p className="text-sm font-semibold text-red-600">{errMsg(info.error)}</p>
      ) : (
        <Form studentId={studentId} info={info.data} month={month} onClose={onClose} onDone={onDone} />
      )}
    </Modal>
  );
}

type NextInfo = Awaited<ReturnType<typeof api.offlineNextPeriod>>;

function Form({ studentId, info, month, onClose, onDone }: { studentId: string; info: NextInfo; month?: string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  // Kompyuter soati oldinda bo'lsa, server «kelajakdagi sana» deb rad etardi (2026-12-19): sana serverdan
  const today = info.today;
  const fee = info.feeUzs ?? 0;
  const [amount, setAmount] = useState(fee ? String(fee) : "");
  const [note, setNote] = useState("Naqd");
  // Aniq oy qatoridan ochilgan bo'lsa, davr shu oyda boshlanadi: navbatdagi (kelajakdagi) davr indamay qo'yilib ketmasin
  const initial = month ? periodStartInMonth(month, info.nextPeriodStart, info.startedOn) : info.nextPeriodStart;
  const [start, setStart] = useState(initial);
  const [end, setEnd] = useState(defaultPeriodEnd(initial));
  const [paidOn, setPaidOn] = useState(today);
  const sum = Number(amount || 0);
  const months = start && end ? periodMonths(start, end) : null;
  // Necha oylik: davr boshidan n oy, summa oylik × n (summani keyin o'zgartirsa bo'ladi)
  const pickMonths = (n: number) => (setEnd(periodEndFor(start, n)), fee && setAmount(String(fee * n)));
  // Summa oylikka karrali bo'lsa (masalan, 1 000 000 = 2 oy), davr ham shuncha oyga cho'ziladi
  const onAmount = (v: string) => {
    const digits = v.replace(/\D/g, "").slice(0, 9);
    setAmount(digits);
    const n = fee ? Number(digits) / fee : 0;
    if (start && Number.isInteger(n) && n >= 1 && n <= 12) setEnd(periodEndFor(start, n));
  };
  const late = start && paidOn ? Math.max(0, daysBetween(start, paidOn)) : 0;
  const ahead = !!start && start > today;
  const badRange = !!start && !!end && end < start;
  const tooSmall = sum > 0 && sum < 1000;
  const bad = !start || !end || !paidOn || badRange || paidOn > today || tooSmall || (!sum && !fee);
  const save = useMutation({
    mutationFn: () => api.markOffline({ studentId, periodStart: start, periodEnd: end, paidOn, amountUzs: sum || undefined, note: note.trim() || null }),
    onSuccess: () => {
      toast(info.approvedParents ? "Belgilandi. Ota-onaga xabar yuborildi" : "Belgilandi");
      onDone();
      onClose();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <>
      <p className="mb-1 text-sm text-ink-2">
        <b>{info.name}</b>
        {fee ? ` · oylik ${formatSum(fee)} soʻm` : ""}
      </p>
      <p className="mb-4 text-xs text-ink-3">{startHint(info, initial === info.nextPeriodStart)}</p>
      <Field label="Necha oyga">
        <div className="flex gap-2">
          {[1, 2, 3].map((n) => (
            <button key={n} type="button" className={`${chip(months === n)} flex-1`} onClick={() => pickMonths(n)} disabled={!start}>
              {n} oy
            </button>
          ))}
        </div>
      </Field>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Field label="Davr boshi">
          <input
            className="input"
            type="date"
            value={start}
            onChange={(e) => (setStart(e.target.value), e.target.value && setEnd(periodEndFor(e.target.value, months ?? 1)))}
          />
        </Field>
        <Field label="Davr oxiri">
          <input className="input" type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
        </Field>
        <Field label="Pul olingan kun">
          <input className="input" type="date" value={paidOn} max={today} onChange={(e) => setPaidOn(e.target.value)} />
        </Field>
        <Field label="Summa (soʻm)">
          <input
            className="input tabular-nums"
            inputMode="numeric"
            value={amount ? formatSum(sum) : ""}
            placeholder={fee ? formatSum(fee) : "500 000"}
            onChange={(e) => onAmount(e.target.value)}
          />
        </Field>
      </div>
      <AmountHint sum={sum} fee={fee} months={months} tooSmall={tooSmall} />
      {ahead && (
        <p className="mt-3 rounded-lg border border-red-500/20 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
          Bu davr hali boshlanmagan: {fmtYmd(start)} dan. Oldindan toʻlov boʻlmasa, davr boshini toʻgʻrilang.
        </p>
      )}
      {late > PAY_GRACE_DAYS && (
        <p className="mt-3 rounded-lg border border-amber-500/20 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
          Pul davr boshidan {late} kun keyin olingan koʻrinadi. Oldinroq olgan boʻlsangiz, «Pul olingan kun»ni toʻgʻrilang.
        </p>
      )}
      {badRange && <p className="mt-3 text-xs font-semibold text-red-600">Davr oxiri boshidan oldin boʻlishi mumkin emas.</p>}
      <div className="mt-3">
        <Field label="Izoh">
          <input className="input" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {["Naqd", "Kartaga", "Chegirma"].map((n) => (
          <button key={n} type="button" className={chip(note === n)} onClick={() => setNote(n)}>
            {n}
          </button>
        ))}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn-secondary" onClick={onClose}>
          Bekor qilish
        </button>
        <button className="btn-primary" disabled={save.isPending || bad} onClick={() => !save.isPending && save.mutate()}>
          <Check size={16} /> {ahead ? "Oldindan toʻladi" : "Toʻladi"}
          {sum ? ` · ${formatSum(sum)}` : ""}
        </button>
      </div>
    </>
  );
}

const chip = (on: boolean) =>
  `h-10 rounded-full border px-4 text-sm font-semibold sm:h-9 sm:px-3 ${on ? "border-brand bg-brand text-white" : "border-line text-ink-2 hover:bg-surface-2"}`;

function startHint(info: NextInfo, isNext: boolean) {
  const started = `Oʻqishni boshlagan: ${info.startedOn ? fmtYmd(info.startedOn) : "kiritilmagan"}. `;
  if (!isNext)
    return `${started}Davr tanlangan oy boʻyicha qoʻyildi${info.coveredUntil ? `, oxirgi toʻlangan davr ${shortDate(info.coveredUntil)} gacha` : ""}.`;
  if (info.coveredUntil) return `${started}Oxirgi toʻlangan davr ${shortDate(info.coveredUntil)} gacha edi: yangi davr keyingi kundan boshlandi.`;
  if (info.startedOn) return `${started}Hali toʻlamagan: birinchi davr oʻqishni boshlagan kundan qoʻyildi.`;
  return `${started}Davr boshini oʻzi boshlagan kundan qoʻying (oʻquvchi sahifasida sanani kiritsangiz, keyingi safar oʻzi qoʻyiladi).`;
}

/** Summa oylikka nisbatan: 2 oylik, oylikdan kam (qisman) va h.k. — xato summa yozilmasin */
function AmountHint({ sum, fee, months, tooSmall }: { sum: number; fee: number; months: number | null; tooSmall: boolean }) {
  if (tooSmall)
    return (
      <p className="mt-2 text-xs font-semibold text-red-600">
        Summa juda kichik: toʻliq yozing. Bepul oʻqisa, toʻlov kiritmang: roʻyxatdagi «Narxi» → «Bepul».
      </p>
    );
  if (!sum || !fee) return null;
  const k = sum / fee;
  const text = Number.isInteger(k)
    ? `${k} oylik toʻlov${months && months !== k ? ` — lekin davr ${months} oy: tekshiring` : ""}`
    : k < 1
      ? `Oylikdan kam (${Math.round(k * 100)}%): qisman toʻlov`
      : `Oylikning ${k.toFixed(1).replace(".", ",")} barobari`;
  const warn = !Number.isInteger(k) || (months !== null && months !== k);
  return <p className={`mt-2 text-xs font-semibold ${warn ? "text-amber-800" : "text-ink-3"}`}>{text}</p>;
}
