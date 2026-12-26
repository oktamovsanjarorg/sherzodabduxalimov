import {
  addDays,
  alsoRest,
  currentMonth,
  dayWith,
  debtSince,
  followUpLine,
  formatDay,
  formatMoney,
  formatPhone,
  owedLabel,
  restTotal,
  tashkentToday,
  WEEKDAYS_UZ,
  type FollowUps,
} from "@onatili/shared";
import { Button, Calendar, Chevron, cx, Sheet } from "@onatili/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CalendarCheck, MessageSquareText, Phone, UserX, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { api, errMsg } from "../../lib/api";
import { R } from "../../lib/routes";
import { useToast } from "../../lib/toast";
import { useUndoToast } from "../../lib/undo";
import { CallStep, ReasonStep } from "./FollowUpSteps";
import { SheetTitle } from "./SheetTitle";
import type { LedgerItem } from "./useLedger";

/** Kim toʻlamadi: guruh oʻquvchisi yoki obunasini uzaytirmagan online oʻquvchi */
export interface Debtor {
  studentId: string;
  name: string;
  phone: string | null;
  /** Nima uchun, qancha va necha kundan beri toʻlamagan: har gap alohida qatorda */
  owes: string[];
  /** «Qaysi kuni toʻlaydi?» tagidagi summa */
  sum: string | null;
  lastPromise: string | null;
  /** Guruhda oʻqiydi: «Ketgan» arxivga oʻtkazadi. Online oʻquvchida bu tugma yoʻq */
  inGroup: boolean;
}
interface Props {
  who: Debtor;
  onClose: () => void;
  onDone: () => void;
}

export function debtorOf(r: LedgerItem): Debtor {
  const { what, months } = owedLabel(r);
  const sum = (more: number) => (r.feeUzs ? formatMoney(r.feeUzs * months + more) : null);
  const from = r.coveredUntil ?? r.startedOn;
  const since = r.state === "DEBTOR" && from ? debtSince(from, tashkentToday()) : null;
  const rest = restTotal(r.partials);
  return {
    studentId: r.studentId,
    name: r.name,
    phone: r.phone,
    owes: [[what, sum(0), "toʻlamagan"].filter(Boolean).join(" "), since, alsoRest(rest)].filter((t) => !!t).map(String),
    sum: sum(rest),
    lastPromise: r.promise?.date ?? null,
    inGroup: true,
  };
}

/** «Toʻlamadi»: vaʼda berdi (kun tanlanadi), qoʻngʻiroq, sababi (oldingi yozuvlar bilan) yoki ketgan */
export function NotPaidSheet(p: Props) {
  const [step, setStep] = useState<"menu" | "promise" | "call" | "reason">("menu");
  const past = useQuery({ queryKey: ["follow-ups", p.who.studentId], queryFn: () => api.followUps(p.who.studentId) });
  if (step === "promise") return <PromiseStep {...p} />;
  if (step === "call") return <CallStep {...p} parents={past.data?.parents ?? []} />;
  if (step === "reason") return <ReasonStep {...p} notes={past.data?.notes ?? []} />;
  return <Menu {...p} past={past.data} onStep={setStep} />;
}

function Menu({ who, past, onClose, onDone, onStep }: Props & { past?: FollowUps; onStep: (s: "promise" | "call" | "reason") => void }) {
  const navigate = useNavigate();
  const leave = useLeave({ who, onClose, onDone });
  const parent = past?.parents[0];
  return (
    <Sheet
      open
      onClose={onClose}
      title={
        <SheetTitle
          sub={who.owes.map((t) => (
            <span key={t} className="block">
              {t}
            </span>
          ))}
        >
          {who.name}
        </SheetTitle>
      }
    >
      <div className="-mx-4 flex flex-col">
        <MenuRow
          Icon={CalendarCheck}
          title="Vaʼda berdi"
          sub={who.lastPromise ? `Oldingi vaʼdasi: ${dayWith(who.lastPromise, "")}` : "Qaysi kuni toʻlashini belgilaysiz"}
          onClick={() => onStep("promise")}
        />
        {who.phone || parent ? (
          <MenuRow
            Icon={Phone}
            title="Qoʻngʻiroq qilish"
            sub={who.phone ? formatPhone(who.phone) : `${parent?.label} ${formatPhone(parent?.phone ?? "")}`}
            onClick={() => onStep("call")}
          />
        ) : (
          <MenuRow Icon={Phone} title="Telefon raqami yoʻq" sub="Oʻquvchi kartasini ochish" onClick={() => navigate(R.student(who.studentId))} />
        )}
        <MenuRow Icon={MessageSquareText} title="Sababi" sub="Nega toʻlamaganini yozib qoʻyasiz" onClick={() => onStep("reason")}>
          <PastNotes notes={past?.notes.slice(0, 3) ?? []} />
        </MenuRow>
        {who.inGroup && (
          <MenuRow Icon={UserX} title="Ketgan" sub="Endi toʻlamaydi, arxivga oʻtadi" onClick={() => leave.mutate()} disabled={leave.isPending} danger />
        )}
      </div>
    </Sheet>
  );
}

/** Oldingi yozuvlar: «20-dekabr: maosh olgach toʻlaymiz dedi» */
function PastNotes({ notes }: { notes: FollowUps["notes"] }) {
  if (!notes.length) return null;
  return (
    <span className="mt-2 flex flex-col gap-1.5">
      {notes.map((n) => {
        const { day, text } = followUpLine(n);
        return (
          <span key={n.id} className="block break-words text-ds-sm">
            <span className="text-ds-ink2">{day}:</span> {text}
          </span>
        );
      })}
    </span>
  );
}

/** «Ketgan»: tasdiq soʻralmaydi, xato bosilsa xabardan yoki «Arxiv»dan qaytariladi */
function useLeave({ who, onClose, onDone }: Props) {
  const toast = useToast();
  const undoToast = useUndoToast();
  return useMutation({
    mutationFn: () => api.finishStudent(who.studentId),
    onSuccess: () => {
      undoToast("Arxivga oʻtdi", () => api.restoreStudent(who.studentId), onDone);
      onDone();
      onClose();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
}

function MenuRow(p: { Icon: LucideIcon; title: string; sub: string; danger?: boolean; disabled?: boolean; onClick: () => void; children?: ReactNode }) {
  return (
    <button
      type="button"
      disabled={p.disabled}
      className="flex w-full items-start gap-3.5 border-t border-ds-line px-4 py-3.5 text-left active:bg-ds-soft disabled:opacity-50"
      onClick={p.onClick}
    >
      <span
        className={cx("grid size-11 flex-none place-items-center rounded-ds-ctl", p.danger ? "bg-ds-pen-soft text-ds-pen" : "bg-ds-soft text-ds-brand-ink")}
      >
        <p.Icon size={21} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cx("block text-ds-h2 font-[650]", p.danger && "text-ds-pen")}>{p.title}</span>
        <span className="block text-ds-sm text-ds-ink2">{p.sub}</span>
        {p.children}
      </span>
      <span className="flex h-11 flex-none items-center">
        <Chevron />
      </span>
    </button>
  );
}

const weekday = (ymd: string) => WEEKDAYS_UZ[new Date(`${ymd}T00:00:00Z`).getUTCDay()];

function PromiseStep({ who, onClose, onDone }: Props) {
  const toast = useToast();
  const undoToast = useUndoToast();
  const today = tashkentToday();
  const near = [1, 3, 6].map((n) => addDays(today, n));
  const [date, setDate] = useState("");
  const [picking, setPicking] = useState(false);
  const other = !!date && !near.includes(date);
  const save = useMutation({
    mutationFn: () => api.addFollowUp({ studentId: who.studentId, month: currentMonth(), kind: "PROMISE", promisedAt: date }),
    onSuccess: (r) => {
      undoToast(`${dayWith(date, "da", today)} toʻlaydi`, () => api.removeFollowUp(r.id), onDone);
      onDone();
      onClose();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <Sheet open onClose={onClose} title={<SheetTitle sub={[who.name, who.sum].filter(Boolean).join(", ")}>Qaysi kuni toʻlaydi?</SheetTitle>}>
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
