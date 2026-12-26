import { absenceLine, ATTENDANCE_LABELS, type AttendanceStatusName, type StudentDetail } from "@onatili/shared";
import { fmtDate, fmtDateTime } from "../../lib/format";
import { Badge } from "../ui";
import { Section } from "./shared";

const ATT_TONE: Record<AttendanceStatusName, "green" | "amber" | "red" | "blue"> = { PRESENT: "green", LATE: "amber", ABSENT: "red", EXCUSED: "blue" };

export function StudentAttendance({ s }: { s: StudentDetail }) {
  return (
    <Section title="Davomat">
      <Attendance s={s} />
    </Section>
  );
}

export function StudentActivity({ s }: { s: StudentDetail }) {
  return (
    <Section title="Ilovadagi faolligi">
      <Activity s={s} />
    </Section>
  );
}

function Attendance({ s }: { s: StudentDetail }) {
  const c = s.attendance.counts;
  const total = c.PRESENT + c.LATE + c.ABSENT + c.EXCUSED;
  if (!total) return <p className="text-sm text-ink-3">Hali davomat belgilanmagan.</p>;
  return (
    <>
      <div className="mb-3 grid grid-cols-4 gap-2 text-center">
        {(["PRESENT", "LATE", "ABSENT", "EXCUSED"] as const).map((k) => (
          <div key={k} className="rounded-lg bg-surface-2 py-2">
            <p className="text-lg font-bold">{c[k]}</p>
            <p className="text-[11px] text-ink-3">{ATTENDANCE_LABELS[k]}</p>
          </div>
        ))}
      </div>
      <div className="max-h-56 divide-y divide-line overflow-y-auto" tabIndex={0} aria-label="Oxirgi davomat belgilari">
        {s.attendance.recent.map((a) => (
          <div key={a.date} className="flex items-center gap-2 py-1.5 text-sm">
            <span className="w-24 shrink-0 text-ink-3">{fmtDate(a.date)}</span>
            <span className="shrink-0 whitespace-nowrap">
              <Badge tone={ATT_TONE[a.status]}>{ATTENDANCE_LABELS[a.status]}</Badge>
            </span>
            {a.grade && <span className="shrink-0 text-xs font-bold text-ink-2">{a.grade}/5</span>}
            {(a.note || a.status === "ABSENT" || a.reason) && (
              <span className="min-w-0 flex-1 text-xs text-ink-3 [overflow-wrap:anywhere]">
                {a.status === "ABSENT" || a.status === "EXCUSED" ? absenceLine(a) : a.note}
              </span>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

function Activity({ s }: { s: StudentDetail }) {
  const a = s.activity;
  const row = (label: string, v: string | null, empty: string) => (
    <div className="flex justify-between gap-3 py-1.5 text-sm">
      <span className="text-ink-3">{label}</span>
      {v ? <b>{fmtDateTime(v)}</b> : <span className="text-ink-4">{empty}</span>}
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="divide-y divide-line">
        {row("Botga ulangan", a.botJoinedAt, s.telegramLinked ? "nomaʼlum" : "hali kirmagan")}
        {row("Botga oxirgi kirgan", a.lastBotAt, "maʼlumot yoʻq")}
        {row("Ilovani oxirgi ochgan", a.lastAppAt, "maʼlumot yoʻq")}
      </div>
      <div>
        <p className="mb-1.5 text-[13px] font-semibold text-ink-3">Oxirgi ochilgan darslar</p>
        {a.lessons.length === 0 ? (
          <p className="text-sm text-ink-4">Hali dars ochmagan</p>
        ) : (
          <ul className="divide-y divide-line">
            {a.lessons.map((l) => (
              <li key={l.lessonId} className="flex items-start gap-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{l.title}</p>
                  <p className="truncate text-xs text-ink-3">{l.topicTitle}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs">{fmtDateTime(l.openedAt)}</p>
                  {l.completedAt ? <Badge tone="green">tugatgan</Badge> : <span className="text-[11px] text-ink-4">ochgan</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-[11px] text-ink-4">Vaqtlar 16.11.2026 dan boshlab yoziladi: undan oldingi kirishlar saqlanmagan.</p>
    </div>
  );
}
