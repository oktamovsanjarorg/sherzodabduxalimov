import { addDays, MONTHS_UZ, tashkentToday } from "@onatili/shared";
import { Card, IconButton, Note, Search, Skeleton } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { api, errMsg } from "../../lib/api";
import { matches } from "../../lib/search";

const monthName = (ym: string) => `${MONTHS_UZ[Number(ym.slice(5)) - 1]}, ${ym.slice(0, 4)}`;
const shift = (ym: string, n: number) => addDays(`${ym}-01`, n > 0 ? 32 : -1).slice(0, 7);

/** Oylik jadval (maket panel-04): kun bo'yicha baho yoki ✕, oxirida kelgan kunlar va o'rtacha baho */
export function MonthView({ groupId }: { groupId: string }) {
  const [month, setMonth] = useState(tashkentToday().slice(0, 7));
  const [q, setQ] = useState("");
  const m = useQuery({ queryKey: ["attendance-month", groupId, month], queryFn: () => api.attendanceMonth(groupId, month) });
  const thisMonth = tashkentToday().slice(0, 7);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <IconButton label="Oldingi oy" onClick={() => setMonth(shift(month, -1))}>
          <ChevronLeft size={20} />
        </IconButton>
        <b className="min-w-32 text-center">{monthName(month)}</b>
        <IconButton label="Keyingi oy" disabled={month >= thisMonth} onClick={() => setMonth(shift(month, 1))}>
          <ChevronRight size={20} />
        </IconButton>
        <Search label="Oʻquvchini qidirish" className="ml-auto w-full md:w-64" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {m.isPending && <Skeleton className="h-60 w-full" />}
      {m.isError && <Note tone="bad">{errMsg(m.error)}</Note>}
      {m.data && m.data.days.length === 0 && <Note tone="warn">Bu oyda davomat olinmagan.</Note>}
      {m.data && m.data.days.length > 0 && (
        <Card flush className="overflow-x-auto">
          <table className="w-full min-w-max text-ds-sm">
            <thead>
              <tr className="border-b border-ds-line text-ds-ink2">
                <th className="sticky left-0 bg-ds-paper px-4 py-2 text-left font-semibold">Oʻquvchi ({m.data.rows.length})</th>
                {m.data.days.map((d) => (
                  <th key={d} className="px-1 py-2 font-semibold">
                    {Number(d.slice(8))}
                  </th>
                ))}
                <th className="px-3 py-2 text-right font-semibold">Kelgan</th>
                <th className="px-3 py-2 text-right font-semibold">Oʻrtacha baho</th>
              </tr>
            </thead>
            <tbody>
              {m.data.rows
                .filter((r) => matches(q, r.student.name, r.student.username, r.student.phone))
                .map((r) => {
                  const days = m.data.days.length;
                  const present = Object.values(r.marks).filter((x) => x === "PRESENT" || x === "LATE").length;
                  const gs = Object.values(r.grades);
                  const avg = gs.length ? (gs.reduce((a, b) => a + b, 0) / gs.length).toFixed(1).replace(".", ",") : "–";
                  return (
                    <tr key={r.student.studentId} className="border-b border-ds-line last:border-0">
                      <td className="sticky left-0 max-w-[170px] truncate bg-ds-paper px-4 py-2 font-semibold">{r.student.name}</td>
                      {m.data.days.map((d) => {
                        const x = r.marks[d];
                        const absent = x === "ABSENT" || x === "EXCUSED";
                        return (
                          <td key={d} className="px-1 py-1 text-center">
                            {x ? (
                              <span
                                title={absent ? "Kelmadi" : r.grades[d] ? `Baho ${r.grades[d]}` : "Keldi"}
                                className={`inline-grid size-7 place-items-center rounded-md text-[12px] font-semibold ${absent ? "bg-ds-pen-soft text-ds-pen" : "bg-ds-soft text-ds-brand-ink"}`}
                              >
                                {absent ? "✕" : (r.grades[d] ?? "✓")}
                              </span>
                            ) : (
                              <span className="text-ds-faint">·</span>
                            )}
                          </td>
                        );
                      })}
                      <td className={`px-3 py-2 text-right font-semibold ${present / days < 0.6 ? "text-ds-pen" : ""}`}>
                        {present} / {days}
                      </td>
                      <td className="px-3 py-2 text-right">{avg}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </Card>
      )}
      <p className="px-1 text-ds-xs text-ds-ink2">Raqam — dars bahosi, ✓ — keldi (bahosiz), ✕ — kelmadi.</p>
    </div>
  );
}
