import { absenceWord, type AttendanceStatusName, type MyToday } from "@onatili/shared";
import { AttendanceStrip, Card, CardHead, type AttendanceDay } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { AppLink } from "../../components/AppLink";
import { api, type MyAttendance } from "../../lib/api";
import { nearDay, weekdayDate } from "../../lib/dates";
import { R } from "../../lib/routes";

const VERB: Record<AttendanceStatusName, string> = {
  PRESENT: "keldingiz",
  LATE: "kechikib keldingiz",
  ABSENT: "kelmadingiz",
  EXCUSED: "sababli kelmadingiz",
};
const DAY: Record<AttendanceStatusName, AttendanceDay["status"]> = { PRESENT: "present", LATE: "late", ABSENT: "absent", EXCUSED: "none" };
const STRIP = 8;

const came = (s: AttendanceStatusName) => s === "PRESENT" || s === "LATE";

/** «Shu oyda 8 darsdan 7 tasiga keldingiz». Sababli kelmagan kun hisobga kirmaydi (ota-ona koʻrinishi bilan bir xil qoida) */
function monthLine(records: MyAttendance["records"], today: string): string | null {
  const month = records.filter((r) => r.date.slice(0, 7) === today.slice(0, 7) && r.status !== "EXCUSED");
  if (!month.length) return null;
  const n = month.filter((r) => came(r.status)).length;
  if (n === month.length) return `Shu oyda ${month.length} ta darsning hammasiga keldingiz.`;
  return `Shu oyda ${month.length} ta darsdan ${n} tasiga keldingiz.`;
}

/** Oxirgi dars: keldi, baho, izoh; ostida oxirgi 8 dars chizigʻi. Guruhsiz oʻquvchida chiqmaydi */
export function LessonCard({ lesson, today }: { lesson: NonNullable<MyToday["lastLesson"]>; today: string }) {
  // Chiziq va oylik hisob: davomat sahifasi bilan bitta soʻrov (keshdan darhol)
  const att = useQuery({ queryKey: ["my-attendance"], queryFn: api.myAttendance });
  const records = att.data?.records ?? [];
  const last = [...records].sort((a, b) => a.date.localeCompare(b.date)).slice(-STRIP);
  const near = nearDay(lesson.date, today);
  const when = near === "bugun" ? "Bugun" : near === "kecha" ? "Kecha" : "Oxirgi darsga";
  const grade = lesson.grade && came(lesson.status) ? `, baho ${lesson.grade}` : "";
  const extra = lesson.reason ? `Sababi: ${absenceWord(lesson.reason)}.` : lesson.note ? `Ustoz izohi: ${lesson.note}` : monthLine(records, today);
  return (
    <Card data-testid="today-lesson">
      <CardHead title="Oxirgi dars" right={<AppLink to={R.attendance}>Davomat</AppLink>} />
      <p className={`text-[16px] font-[650] ${came(lesson.status) ? "" : "text-ds-pen"}`}>
        {when} {VERB[lesson.status]}
        {grade}
      </p>
      <p className="mb-2.5 mt-0.5 text-ds-sm text-ds-ink2">
        {weekdayDate(lesson.date)}. {extra}
      </p>
      <AttendanceStrip
        label={`Oxirgi ${last.length} darsdan ${last.filter((r) => came(r.status)).length} tasiga keldingiz`}
        days={last.map((r) => ({ status: DAY[r.status], grade: r.grade }))}
      />
    </Card>
  );
}
