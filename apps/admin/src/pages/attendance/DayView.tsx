import { tashkentToday, type AttendanceNotifyResult } from "@onatili/shared";
import { Button, Foot, Kbd, Note, Search, Sheet, Skeleton, TextLink } from "@onatili/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { api, errMsg } from "../../lib/api";
import { matches } from "../../lib/search";
import { useToast } from "../../lib/toast";
import { DayRow } from "./DayRow";
import { DoneScreen } from "./DoneScreen";
import { MarkSheet } from "./MarkSheet";
import { absentSub, dayState, DEFAULT_MARK, isExcused, saveItems, toMark, type DayRow as Row, type Mark } from "./marks";

/** Hech kim belgilanmagan: adashib saqlab yuborilmasin */
function ConfirmAll({ open, total, onClose, onYes }: { open: boolean; total: number; onClose: () => void; onYes: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Hamma keldimi?">
      <p className="text-ds-ink2">
        Hech kim «kelmadi» deb belgilanmadi va baho qoʻyilmadi. {total} oʻquvchining hammasi «keldi» deb saqlanadi va ota-onalarga yuboriladi.
      </p>
      <Button full onClick={onYes}>
        Ha, hamma keldi
      </Button>
      <Button full variant="sec" onClick={onClose}>
        Qaytish
      </Button>
    </Sheet>
  );
}

/** Kunlik davomat (maket panel-03): hamma «keldi» deb turadi, ustoz kelmaganlarni belgilaydi; bitta tugma saqlaydi va ota-onaga yuboradi */
export function DayView({ groupId, date, title }: { groupId: string; date: string; title: string }) {
  const toast = useToast();
  const qc = useQueryClient();
  const day = useQuery({ queryKey: ["attendance", groupId, date], queryFn: () => api.attendanceDay(groupId, date) });
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState<{ sent: AttendanceNotifyResult | null; sendError: boolean } | null>(null);

  useEffect(() => {
    if (day.data) setMarks(Object.fromEntries(day.data.rows.map((r) => [r.student.studentId, toMark(r)])));
  }, [day.data]);

  const rows = useMemo(() => day.data?.rows ?? [], [day.data]);
  const st = useMemo(() => dayState(rows, marks, date === tashkentToday()), [rows, marks, date]);
  const get = (id: string) => marks[id] ?? DEFAULT_MARK;
  const patch = (id: string, p: Partial<Mark>) => setMarks((m) => ({ ...m, [id]: { ...get(id), ...p } }));
  /** Adashib bosib qaytarilsa asl holatiga keladi. Kelmaganga baho va izoh yozilmaydi: sababini bot soʻraydi */
  const toggle = (r: Row, present: boolean) => {
    if (get(r.student.studentId).present === present) return;
    const saved = toMark(r);
    patch(r.student.studentId, saved.present === present ? saved : { present, grade: null, note: "" });
  };

  const save = useMutation({
    mutationFn: async () => {
      await api.saveAttendance(groupId, { date, items: saveItems(rows, marks) });
      // Saqlandi: yuborish xato bo'lsa ham yozuv yo'qolmaydi, ustoz keyin qayta yuboradi
      return api.notifyAttendance(groupId, date).then(
        (sent) => ({ sent, sendError: false }),
        () => ({ sent: null, sendError: true }),
      );
    },
    onSuccess: (r) => {
      setDone(r);
      qc.invalidateQueries({ queryKey: ["attendance", groupId] });
      qc.invalidateQueries({ queryKey: ["admin-today"] });
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  // Belgilamay saqlab yuborish xavfi: yangi kunda hech narsa o'zgartirilmagan bo'lsa tasdiq so'raladi
  const submit = () => (st.isNew && st.changed === 0 && !rows.some(isExcused) ? setConfirm(true) : save.mutate());
  const nothing = !st.isNew && st.changed === 0 && st.unsent === 0;

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !save.isPending && !nothing && rows.length && !done) {
        e.preventDefault();
        submit();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (day.isPending) return <Skeleton className="h-80 w-full" />;
  if (day.isError) return <Note tone="bad">{errMsg(day.error)}</Note>;
  if (rows.length === 0) return <Note tone="warn">Guruhda oʻquvchi yoʻq. Oʻquvchilar boʻlimidan qoʻshing.</Note>;
  if (done) return <DoneScreen title={title} rows={rows} marks={marks} sent={done.sent} sendError={done.sendError} onBack={() => setDone(null)} />;

  const absent = rows.filter((r) => !get(r.student.studentId).present).length;
  const visible = rows.filter((r) => matches(q, r.student.name, r.student.username, r.student.phone));
  const onKey = (r: Row) => (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey) return;
    const id = r.student.studentId;
    const li = e.currentTarget.closest("li");
    const go = (el: Element | null | undefined) => (el?.querySelector("[data-row]") as HTMLElement | null)?.focus();
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      go(e.key === "ArrowDown" ? li?.nextElementSibling : li?.previousElementSibling);
    } else if (e.key === " ") {
      e.preventDefault();
      toggle(r, !get(id).present);
    } else if (/^[1-5]$/.test(e.key) && get(id).present) {
      patch(id, { grade: get(id).grade === Number(e.key) ? null : Number(e.key) });
    }
  };
  const label = nothing ? "Saqlangan" : st.toSend > 0 ? `${st.changed || st.isNew ? "Saqlash va " : ""}${st.toSend} ota-onaga yuborish` : "Saqlash";
  const openRow = open ? rows.find((r) => r.student.studentId === open) : undefined;
  return (
    <div className="flex flex-col gap-3">
      <Search label={`${rows.length} oʻquvchi ichidan qidirish`} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="flex items-center justify-between gap-2 px-1">
        <p className="text-ds-sm">
          <b>{rows.length - absent} keldi</b>
          {absent > 0 && (
            <>
              , <b className="text-ds-pen">{absent} kelmadi</b>
            </>
          )}
        </p>
        <TextLink
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setMarks((m) =>
              Object.fromEntries(
                rows.map((r) => [
                  r.student.studentId,
                  { ...(m[r.student.studentId] ?? DEFAULT_MARK), ...(m[r.student.studentId]?.present === false ? {} : { grade: 5 }) },
                ]),
              ),
            );
          }}
        >
          Hammaga 5
        </TextLink>
      </div>
      <section className="overflow-hidden rounded-ds-card bg-ds-paper">
        <ul>
          {visible.map((r) => {
            const id = r.student.studentId;
            return (
              <DayRow
                key={id}
                name={r.student.name}
                mark={get(id)}
                excused={isExcused(r)}
                absentSub={absentSub(r)}
                onToggle={(present) => toggle(r, present)}
                onOpen={() => setOpen(id)}
                onKey={onKey(r)}
              />
            );
          })}
        </ul>
        {visible.length === 0 && <p className="p-4 text-ds-ink2">«{q}» boʻyicha oʻquvchi topilmadi.</p>}
      </section>
      <Foot className="sticky bottom-[calc(var(--tabbar-h)+8px)] rounded-ds-card border-t-0 shadow-[0_-4px_18px_rgb(14_28_22/0.08)] md:bottom-4">
        <Button full disabled={save.isPending || nothing} onClick={submit}>
          {label}
        </Button>
        <p className="hidden items-center justify-center gap-1.5 text-ds-xs text-ds-ink2 lg:flex">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> qator <Kbd>Probel</Kbd> keldi/kelmadi <Kbd>1</Kbd>–<Kbd>5</Kbd> baho <Kbd>Ctrl</Kbd>+<Kbd>Enter</Kbd> saqlash
        </p>
        <p className="text-center text-ds-xs text-ds-ink2 lg:hidden">Faqat kelmaganlarni belgilang. Sababini bot soʻraydi</p>
      </Foot>
      {openRow && (
        <MarkSheet
          name={openRow.student.name}
          mark={get(open as string)}
          onClose={() => setOpen(null)}
          onDone={(m) => (patch(open as string, m), setOpen(null))}
        />
      )}
      <ConfirmAll
        open={confirm}
        total={rows.length}
        onClose={() => setConfirm(false)}
        onYes={() => {
          setConfirm(false);
          save.mutate();
        }}
      />
    </div>
  );
}
