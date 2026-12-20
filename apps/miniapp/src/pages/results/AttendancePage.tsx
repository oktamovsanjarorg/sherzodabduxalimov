import { Button, Card, EmptyState, ErrorState, AttendanceStrip, List, Page, Skeleton, Stat } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api, type MyAttendance } from "../../lib/api";
import { fmtMonth } from "../../lib/dates";
import { DayRow } from "../parent/ChildAttendancePage";
import { came, stripDays } from "../parent/childText";

type Rec = MyAttendance["records"][number];

/** Oy boʻyicha guruhlash: eng yangi oy birinchi, ichida ham eng yangi kun birinchi */
function byMonth(records: readonly Rec[]): [string, Rec[]][] {
  const sorted = [...records].sort((a, b) => b.date.localeCompare(a.date));
  const map = new Map<string, Rec[]>();
  for (const r of sorted) map.set(r.date.slice(0, 7), [...(map.get(r.date.slice(0, 7)) ?? []), r]);
  return [...map.entries()];
}

/** Oʻrtacha baho: faqat baho qoʻyilgan kunlardan */
function avgGrade(recs: readonly Rec[]): string | null {
  const g = recs.flatMap((r) => (r.grade ? [r.grade] : []));
  return g.length ? (g.reduce((a, b) => a + b, 0) / g.length).toFixed(1).replace(".", ",") : null;
}

function Month({ recs, groupName }: { recs: Rec[]; groupName?: string }) {
  const month = fmtMonth(recs[0]?.date ?? "");
  const came_ = recs.filter((r) => came(r.status)).length;
  const avg = avgGrade(recs);
  const strip = stripDays(recs, 31);
  return (
    <>
      <Card data-testid="attendance-month">
        <div className="flex items-start justify-between gap-3">
          <Stat label={month} value={`${came_} / ${recs.length}`} note={groupName} big />
          {avg && <Stat label="Oʻrtacha baho" value={avg} big className="items-end text-right" />}
        </div>
        <AttendanceStrip days={strip.days} label={strip.label} className="mt-3" />
      </Card>
      <Card flush data-testid="attendance-list">
        <List>
          {recs.map((r) => (
            <DayRow key={r.date} r={r} />
          ))}
        </List>
      </Card>
    </>
  );
}

/** "Natijalar" tabining "Davomat" qismi (maket ilova-09): oy xulosasi, kunlar chizigʻi, har dars */
export function AttendancePage() {
  const q = useQuery({ queryKey: ["my-attendance"], queryFn: api.myAttendance });
  const [shown, setShown] = useState(0);
  const d = q.data;
  const months = d ? byMonth(d.records) : [];
  const cur = months[shown];
  const older = months[shown + 1];

  return (
    <Page className="mx-auto w-full max-w-xl !pt-3" data-testid="attendance">
      {q.isError && !d && <ErrorState text="Internetni tekshirib, qayta urinib koʻring." onRetry={() => void q.refetch()} />}
      {q.isPending && (
        <Card aria-busy="true" aria-label="Yuklanmoqda">
          <Skeleton className="w-1/3" />
          <Skeleton className="mt-3 h-10" />
        </Card>
      )}
      {d && !d.group && !months.length && (
        <Card>
          <EmptyState
            title="Davomat guruhda olinadi"
            text="Siz hozir guruhsiz oʻqiysiz. Ustoz guruhga qoʻshsa, darslarga kelgan kunlaringiz shu yerda chiqadi."
          />
        </Card>
      )}
      {d && d.group && !months.length && (
        <Card>
          <EmptyState
            title="Hali davomat olinmagan"
            text={`${d.group.name}${d.group.schedule ? `, ${d.group.schedule}` : ""}. Darsdan keyin ustoz belgilagan kunlar shu yerda chiqadi.`}
          />
        </Card>
      )}
      {cur && <Month key={cur[0]} recs={cur[1]} groupName={d?.group?.name} />}
      {older && (
        <Button variant="sec" full onClick={() => setShown(shown + 1)}>
          {fmtMonth(older[0])}
        </Button>
      )}
      {shown > 0 && (
        <Button variant="sec" full onClick={() => setShown(0)}>
          Oxirgi oyga qaytish
        </Button>
      )}
    </Page>
  );
}
