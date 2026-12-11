import { ATTENDANCE_LABELS, formatScore, formatSum, type AttendanceStatusName, type ChildDetail, type ChildEssay } from "@onatili/shared";
import { CalendarCheck, ChevronDown, ChevronRight, FileSpreadsheet, PenLine, Wallet } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Empty } from "../ui";
import { formatDate } from "../../lib/hooks";

const TONE: Record<AttendanceStatusName, string> = {
  PRESENT: "bg-success/15 text-success",
  LATE: "bg-amber-500/15 text-amber-600",
  ABSENT: "bg-danger/15 text-danger",
  EXCUSED: "bg-hint/15 text-hint",
};
const ymd = (d: string) => d.split("-").reverse().join(".");
export const pctTone = (p: number) => (p >= 80 ? "bg-success/15 text-success" : p >= 50 ? "bg-brand-soft text-brand" : "bg-danger/15 text-danger");

export function AttendanceSection({ d }: { d: ChildDetail }) {
  const [all, setAll] = useState(false);
  const recs = d.attendance.records;
  if (!recs.length) return <Empty Icon={CalendarCheck} title="Hali davomat olinmagan" hint="Darsdan keyin ustoz belgilagan kunlar shu yerda ko'rinadi." />;
  const shown = all ? recs : recs.slice(0, 12);
  return (
    <>
      <ul className="card divide-y divide-hint/10 py-1">
        {shown.map((r) => (
          <li key={r.date} className="flex items-center gap-3 py-2.5">
            <span className="flex-1 text-sm font-semibold">
              {ymd(r.date)}
              {r.note && <span className="block text-xs font-normal text-hint">{r.note}</span>}
            </span>
            {r.grade && <span className="text-sm font-extrabold tabular-nums">{r.grade}/5</span>}
            <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${TONE[r.status]}`}>{ATTENDANCE_LABELS[r.status]}</span>
          </li>
        ))}
      </ul>
      {!all && recs.length > shown.length && (
        <button className="tap mt-2 w-full py-2 text-sm font-bold text-brand" onClick={() => setAll(true)}>
          Hammasini ko'rsatish ({recs.length})
        </button>
      )}
    </>
  );
}

export function TestsSection({ d }: { d: ChildDetail }) {
  if (!d.tests.length && !d.pendingTests.length)
    return <Empty Icon={FileSpreadsheet} title="Hali test natijasi yo'q" hint="Ustoz offline test natijalarini e'lon qilganda shu yerda chiqadi." />;
  return (
    <>
      {d.pendingTests.length > 0 && (
        <ul className="card mb-3 divide-y divide-hint/10 py-1">
          {d.pendingTests.map((t) => (
            <li key={t.id} className="flex items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{t.title}</span>
                <span className="block text-xs text-hint">{t.takenAt ? `${formatDate(t.takenAt)} · ` : ""}natija ustoz tekshirgach chiqadi</span>
              </span>
              <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-600">Tekshirilmoqda</span>
            </li>
          ))}
        </ul>
      )}
      {d.tests.length > 0 && <TestList d={d} />}
    </>
  );
}

function TestList({ d }: { d: ChildDetail }) {
  const navigate = useNavigate();
  return (
    <ul className="card divide-y divide-hint/10 py-1">
      {d.tests.map((t) => (
        <li key={t.id}>
          <button className="tap flex w-full items-center gap-3 py-2.5 text-left" onClick={() => navigate(`/external/${t.id}`)}>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{t.title}</span>
              <span className="block text-xs text-hint">
                {[t.takenAt && formatDate(t.takenAt), `${t.correct}/${t.questionCount} to'g'ri`, `${t.rank}-o'rin / ${t.participants}`]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${pctTone(t.percent)}`}>{Math.round(t.percent)}%</span>
            <ChevronRight size={16} className="text-hint" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function EssayItem({ e }: { e: ChildEssay }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const detail = e.comment || e.bands.length > 0;
  return (
    <li className="card">
      <button
        className="tap flex w-full items-start gap-3 text-left"
        onClick={() => (detail ? setOpen(!open) : e.resultId && navigate(`/external/${e.resultId}`))}
      >
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-sm font-semibold">{e.title}</span>
          <span className="block text-xs text-hint">
            {e.kind === "test" ? "Offline test yozma ishi" : "Esse"} · {formatDate(e.date)}
          </span>
          {e.source === "ai" && <span className="mt-1 block text-xs font-semibold text-amber-600">AI taxmini · ustoz hali ko'rmagan</span>}
        </span>
        <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${e.source === "ai" ? "bg-hint/15 text-hint" : pctTone((e.score / e.max) * 100)}`}>
          {formatScore(e.score)}/{e.max}
        </span>
        {detail && <ChevronDown size={16} className={`mt-1 text-hint transition-transform ${open ? "rotate-180" : ""}`} />}
      </button>
      {open && (
        <div className="mt-3 space-y-2 border-t border-hint/10 pt-3">
          {e.comment && <p className="whitespace-pre-wrap rounded-xl bg-brand-soft p-3 text-sm">{e.comment}</p>}
          {e.bands.map((b) => (
            <div key={b.label} className="text-sm">
              <div className="flex justify-between gap-2">
                <span>{b.label}</span>
                <span className="font-bold tabular-nums">
                  {formatScore(b.score)}/{b.max}
                </span>
              </div>
              {b.comment && <p className="text-xs text-hint">{b.comment}</p>}
            </div>
          ))}
          {e.resultId && (
            <button className="tap w-full rounded-xl bg-hint/10 py-2 text-sm font-bold text-brand" onClick={() => navigate(`/external/${e.resultId}`)}>
              Test natijasini ochish
            </button>
          )}
        </div>
      )}
    </li>
  );
}

export function EssaysSection({ d }: { d: ChildDetail }) {
  if (!d.essays.length)
    return <Empty Icon={PenLine} title="Hali baholangan esse yo'q" hint="Farzandingiz yozgan esselar, ustoz bahosi va izohi shu yerda ko'rinadi." />;
  return (
    <ul className="space-y-2">
      {d.essays.map((e) => (
        <EssayItem key={e.id} e={e} />
      ))}
    </ul>
  );
}

export function PaymentsSection({ d }: { d: ChildDetail }) {
  const { offline, subscription } = d.payments;
  if (!offline && !subscription)
    return <Empty Icon={Wallet} title="To'lov ma'lumoti yo'q" hint="Farzandingiz offline guruhda bo'lsa, oylik to'lovlar shu yerda ko'rinadi." />;
  return (
    <div className="space-y-3">
      {offline && (
        <div className="card">
          {!!offline.feeUzs && (
            <p className="text-sm text-hint">
              Oylik to'lov: <b className="text-text">{formatSum(offline.feeUzs)} so'm</b>
            </p>
          )}
          {offline.feeUzs === 0 ? (
            <p className="font-extrabold text-success">Bepul o'qiydi</p>
          ) : offline.overdueDays ? (
            <p className="mt-1 font-extrabold text-danger">To'lov {offline.overdueDays} kun kechikmoqda</p>
          ) : offline.coveredUntil ? (
            <p className="mt-1 font-extrabold text-success">{ymd(offline.coveredUntil)} gacha to'langan</p>
          ) : (
            <p className="mt-1 text-sm text-hint">To'lov ma'lumoti hali kiritilmagan. Savol bo'lsa, ustozga yozing.</p>
          )}
        </div>
      )}
      {subscription && (
        <div className="card">
          <p className="text-sm text-hint">Online obuna</p>
          <p className="font-extrabold">
            {subscription.planName} · {formatDate(subscription.endsAt)} gacha
          </p>
        </div>
      )}
      {offline && offline.history.length > 0 && (
        <ul className="card divide-y divide-hint/10 py-1">
          {offline.history.map((h) => (
            <li key={h.period} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <span>
                <span className="block font-semibold">{h.period}</span>
                <span className="block text-xs text-hint">To'langan kun: {ymd(h.paidOn)}</span>
              </span>
              <span className="font-extrabold tabular-nums">{formatSum(h.amountUzs)} so'm</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
