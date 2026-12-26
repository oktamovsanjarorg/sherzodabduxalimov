import { absenceWord, type ChildDetail } from "@onatili/shared";
import { AttendanceStrip, Card, List, Row, Tag } from "@onatili/ui";
import { weekdayDate } from "../../lib/dates";
import { ChildSubPage, EmptyCard } from "./ChildSubPage";
import { came, stripDays } from "./childText";

type Rec = ChildDetail["attendance"]["records"][number];

/** Ikki holat: keldi yoki kelmadi. «Kechikdi», «sababli» va kelmaganining sababi ostida yoziladi (PLAN, 8-qaror) */
export function DayRow({ r }: { r: Rec }) {
  const word = r.status === "LATE" ? "Kechikib keldi" : r.status === "EXCUSED" ? "Sababli" : null;
  const sub = [word, r.reason && absenceWord(r.reason), r.note].filter(Boolean).join(". ");
  const value = came(r.status) ? r.grade ? `Baho ${r.grade}` : "Keldi" : <Tag tone={r.status === "ABSENT" ? "bad" : "mute"}>Kelmadi</Tag>;
  return <Row title={weekdayDate(r.date)} sub={sub || undefined} value={value} />;
}

/** Davomat: oy xulosasi, oxirgi darslar chizigʻi va har bir dars */
export function ChildAttendancePage() {
  return (
    <ChildSubPage title="Davomat" testId="child-attendance">
      {(d) => {
        const recs = d.attendance.records;
        if (!recs.length) return <EmptyCard>Hali davomat belgilanmagan. Darsdan keyin ustoz belgilagan kunlar shu yerda chiqadi.</EmptyCard>;
        const strip = stripDays(recs, 16);
        return (
          <>
            <Card>
              {d.lesson.monthText && <p className="mb-2.5 font-[550]">{d.lesson.monthText}</p>}
              <AttendanceStrip days={strip.days} label={strip.label} />
            </Card>
            <Card flush>
              <List>
                {recs.map((r) => (
                  <DayRow key={r.date} r={r} />
                ))}
              </List>
            </Card>
          </>
        );
      }}
    </ChildSubPage>
  );
}
