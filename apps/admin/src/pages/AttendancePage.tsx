import { formatDay, tashkentToday, YMD_RE } from "@onatili/shared";
import { Button, Chips, DateField, Note, Page, PageHead, Segment, Skeleton } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api, errMsg } from "../lib/api";
import { R } from "../lib/routes";
import { DayView } from "./attendance/DayView";
import { MonthView } from "./attendance/MonthView";
import { PANEL_PAGE } from "./more/MorePage";

const GROUP_KEY = "onatili-attendance-group";

/** Davomat (maket panel-03, panel-04): guruh, sana, kunlik belgilash yoki oylik jadval */
export function AttendancePage() {
  const navigate = useNavigate();
  const groups = useQuery({ queryKey: ["groups"], queryFn: api.groups });
  const [params] = useSearchParams();
  const today = tashkentToday();
  const [groupId, setGroupId] = useState(() => params.get("group") ?? localStorage.getItem(GROUP_KEY) ?? "");
  const [date, setDate] = useState(() => {
    const d = params.get("date");
    return d && YMD_RE.test(d) && d <= today ? d : today;
  });
  const [view, setView] = useState<"day" | "month">("day");

  const active = (groups.data ?? []).filter((g) => g.isActive);
  useEffect(() => {
    if (groups.data && !active.some((g) => g.id === groupId) && active[0]) setGroupId(active[0].id);
  }, [groups.data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (groupId) localStorage.setItem(GROUP_KEY, groupId);
  }, [groupId]);

  const group = active.find((g) => g.id === groupId);
  const title = group ? `${group.name}${group.schedule && !group.name.includes(group.schedule) ? ` · ${group.schedule}` : ""}` : "Davomat";
  return (
    <Page className={PANEL_PAGE}>
      <PageHead title="Davomat" sub={group ? `${title}, ${formatDay(date, { weekday: date === today })}` : undefined} />
      {groups.isPending && <Skeleton className="h-40 w-full" />}
      {groups.isError && <Note tone="bad">{errMsg(groups.error)}</Note>}
      {groups.data && active.length === 0 && (
        <Note tone="warn" className="flex flex-col items-start gap-2">
          Hali guruh yoʻq. Guruhlar «Oʻquvchilar» boʻlimida yaratiladi.
          <Button size="sm" onClick={() => navigate(`${R.students}?groups=1`)}>
            Guruh yaratish
          </Button>
        </Note>
      )}
      {group && (
        <>
          <Chips label="Guruh" value={groupId} onChange={setGroupId} options={active.map((g) => ({ value: g.id, label: g.name, count: g.studentCount }))} />
          <div className="grid grid-cols-2 items-end gap-2 md:grid-cols-[minmax(0,1fr)_260px]">
            {view === "day" ? <DateField label="Sana" value={date} max={today} onChange={(d) => d && setDate(d)} /> : <span />}
            <Segment
              label="Koʻrinish"
              value={view}
              onChange={setView}
              options={[
                { value: "day", label: "Kunlik" },
                { value: "month", label: "Oylik" },
              ]}
            />
          </div>
          {view === "day" ? (
            <DayView key={`${groupId}-${date}`} groupId={groupId} date={date} title={`${title}, ${formatDay(date)}`} />
          ) : (
            <MonthView key={groupId} groupId={groupId} />
          )}
        </>
      )}
    </Page>
  );
}
