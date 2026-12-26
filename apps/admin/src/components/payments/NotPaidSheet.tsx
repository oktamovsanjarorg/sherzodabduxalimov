import {
  addDays,
  alsoRest,
  currentMonth,
  dayWith,
  debtSince,
  formatDay,
  formatMoney,
  formatPhone,
  owedLabel,
  restTotal,
  tashkentToday,
  WEEKDAYS_UZ,
} from "@onatili/shared";
import { Button, Calendar, Chevron, cx, Sheet } from "@onatili/ui";
import { useMutation } from "@tanstack/react-query";
import { CalendarCheck, Phone, UserX, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { api, errMsg } from "../../lib/api";
import { R } from "../../lib/routes";
import { useToast } from "../../lib/toast";
import { SheetTitle } from "./SheetTitle";
import type { LedgerItem } from "./useLedger";

interface Props {
  r: LedgerItem;
  onClose: () => void;
  onDone: () => void;
}

/** «Toʻlamadi»: vaʼda berdi (kun tanlanadi), qoʻngʻiroq yoki oʻqishni tugatgan */
export function NotPaidSheet(p: Props) {
  const [step, setStep] = useState<"menu" | "promise" | "finish">("menu");
  if (step === "promise") return <PromiseStep {...p} />;
  if (step === "finish") return <FinishStep {...p} />;
  return <Menu {...p} onPromise={() => setStep("promise")} onFinish={() => setStep("finish")} />;
}

const owedSum = (r: LedgerItem, restUzs = 0) => (r.feeUzs ? formatMoney(r.feeUzs * owedLabel(r).months + restUzs) : null);

function Menu({ r, onClose, onPromise, onFinish }: Props & { onPromise: () => void; onFinish: () => void }) {
  const navigate = useNavigate();
  const sum = owedSum(r);
  const from = r.coveredUntil ?? r.startedOn;
  const since = r.state === "DEBTOR" && from ? debtSince(from, tashkentToday()) : null;
  const sub = [`${owedLabel(r).what} ${sum ? `${sum} ` : ""}toʻlamagan`, since, alsoRest(restTotal(r.partials))].filter(Boolean).join(". ");
  return (
    <Sheet open onClose={onClose} title={<SheetTitle sub={sub}>{r.name}</SheetTitle>}>
      <div className="-mx-4 flex flex-col">
        <MenuRow
          Icon={CalendarCheck}
          title="Toʻlayman deb vaʼda berdi"
          sub={r.promise ? `Oldingi vaʼdasi: ${dayWith(r.promise.date, "")}` : "Qaysi kuni toʻlashini belgilaysiz"}
          onClick={onPromise}
        />
        {r.phone ? (
          <MenuRow Icon={Phone} title="Qoʻngʻiroq qilish" sub={formatPhone(r.phone)} href={`tel:${r.phone}`} />
        ) : (
          <MenuRow Icon={Phone} title="Telefon raqami yoʻq" sub="Oʻquvchi kartasini ochish" onClick={() => navigate(R.student(r.studentId))} />
        )}
        <MenuRow Icon={UserX} title="Oʻqishni tugatgan" sub="Endi toʻlamaydi, qarzdorlardan chiqadi" onClick={onFinish} danger />
      </div>
    </Sheet>
  );
}

function MenuRow(p: { Icon: LucideIcon; title: string; sub: string; danger?: boolean; href?: string; onClick?: () => void }) {
  const cls = "flex w-full items-center gap-3.5 border-t border-ds-line px-4 py-3.5 text-left active:bg-ds-soft";
  const body = (
    <>
      <span
        className={cx("grid size-11 flex-none place-items-center rounded-ds-ctl", p.danger ? "bg-ds-pen-soft text-ds-pen" : "bg-ds-soft text-ds-brand-ink")}
      >
        <p.Icon size={21} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cx("block text-ds-h2 font-[650]", p.danger && "text-ds-pen")}>{p.title}</span>
        <span className="block text-ds-sm text-ds-ink2">{p.sub}</span>
      </span>
      <Chevron />
    </>
  );
  return p.href ? (
    // data-button: umumiy «tel:» uslubi (kattalashtirilgan bosish maydoni) qatorni siqib qoʻymasin
    <a href={p.href} data-button="" className={cls}>
      {body}
    </a>
  ) : (
    <button type="button" className={cls} onClick={p.onClick}>
      {body}
    </button>
  );
}

const weekday = (ymd: string) => WEEKDAYS_UZ[new Date(`${ymd}T00:00:00Z`).getUTCDay()];

function PromiseStep({ r, onClose, onDone }: Props) {
  const toast = useToast();
  const today = tashkentToday();
  const near = [1, 3, 6].map((n) => addDays(today, n));
  const [date, setDate] = useState("");
  const [picking, setPicking] = useState(false);
  const other = !!date && !near.includes(date);
  const save = useMutation({
    mutationFn: () => api.addFollowUp({ studentId: r.studentId, month: currentMonth(), kind: "PROMISE", promisedAt: date }),
    onSuccess: () => {
      toast(`Saqlandi: ${dayWith(date, "da", today)} toʻlaydi`);
      onDone();
      onClose();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const sum = owedSum(r, restTotal(r.partials));
  return (
    <Sheet open onClose={onClose} title={<SheetTitle sub={`${r.name}${sum ? `, ${sum}` : ""}`}>Qaysi kuni toʻlaydi?</SheetTitle>}>
      <div role="radiogroup" aria-label="Toʻlov kuni" className="grid grid-cols-2 gap-2.5">
        {near.map((d, i) => (
          <DayCard
            key={d}
            on={date === d && !picking}
            title={i === 0 ? "Ertaga" : weekday(d)}
            sub={dayWith(d, "", today)}
            onClick={() => (setDate(d), setPicking(false))}
          />
        ))}
        <DayCard on={picking || other} title="Boshqa kun" sub={other ? formatDay(date, { today }) : "Kalendardan"} onClick={() => setPicking((v) => !v)} />
      </div>
      {picking && (
        <div className="rounded-ds-card border border-ds-line p-3">
          <Calendar value={date} min={today} onPick={(d) => (setDate(d), setPicking(false))} />
        </div>
      )}
      <Button full disabled={!date || save.isPending} onClick={() => save.mutate()}>
        Saqlash
      </Button>
      <p className="text-center text-ds-sm text-ds-ink2">Shu kungacha eslatma bormaydi</p>
    </Sheet>
  );
}

function DayCard({ on, title, sub, onClick }: { on: boolean; title: ReactNode; sub: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onClick}
      className={cx("min-h-[68px] min-w-0 rounded-ds-ctl border-2 px-2 py-2.5 text-center", on ? "border-ds-brand-ink bg-ds-soft" : "border-ds-line")}
    >
      <span className="block text-ds-h2 font-semibold">{title}</span>
      <span className="block text-ds-sm text-ds-ink2">{sub}</span>
    </button>
  );
}

function FinishStep({ r, onClose, onDone }: Props) {
  const toast = useToast();
  const finish = useMutation({
    mutationFn: () => api.finishStudent(r.studentId),
    onSuccess: () => {
      toast(`${r.name} «Tugatgan» roʻyxatiga oʻtdi`);
      onDone();
      onClose();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <Sheet open onClose={onClose} title={<SheetTitle sub={`${r.name}, ${r.groupName}`}>Oʻqishni tugatganmi?</SheetTitle>}>
      <ul className="flex list-disc flex-col gap-1.5 pl-5">
        <li>Qarzdorlardan va guruhdan chiqadi, eslatma va umumiy eʼlonlar bormaydi.</li>
        <li>Ilovadagi guruh darslari unga yopiladi.</li>
        <li>Davomati, natijalari va toʻlovlari saqlanadi. «Tugatgan» roʻyxatidan istalgan payt qaytarasiz.</li>
      </ul>
      <div className="mt-1 flex flex-col gap-2">
        <Button full variant="danger" disabled={finish.isPending} onClick={() => finish.mutate()}>
          Ha, oʻqishni tugatgan
        </Button>
        <Button full variant="sec" onClick={onClose}>
          Bekor qilish
        </Button>
      </div>
    </Sheet>
  );
}
