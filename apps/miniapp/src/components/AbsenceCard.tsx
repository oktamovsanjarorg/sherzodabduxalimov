import { ABSENCE_KINDS, ABSENCE_LABELS, ABSENCE_TEXT_MAX, absenceWord, type AbsenceAhead, type AbsenceKind } from "@onatili/shared";
import { Button, Card, Chips, Field, Input, List, Note, Row, Sheet } from "@onatili/ui";
import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { api } from "../lib/api";
import { nearDay, shortDay, weekdayDate } from "../lib/dates";
import { haptic } from "../lib/telegram";

interface Child {
  id: string;
  name: string;
}
interface Props {
  ahead: AbsenceAhead;
  /** Toshkent sanasi */
  today: string;
  /** Ota-ona: qaysi farzandi. Oʻquvchining oʻzida berilmaydi */
  child?: Child;
  /** `absence` shu soʻrov javobida keladi: saqlangach oʻsha yangilanadi */
  queryKey: QueryKey;
}

const WRAP = "flex-wrap !overflow-visible";
const errText = (e: unknown) => (e instanceof Error ? e.message : "Saqlab boʻlmadi, qayta urinib koʻring");

/** Yangi holat sahifa javobidagi `absence` oʻrniga qoʻyiladi */
function useAbsence<T>(queryKey: QueryKey, fn: (v: T) => Promise<{ absence: AbsenceAhead | null }>, done?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: ({ absence }) => {
      haptic();
      qc.setQueryData(queryKey, (old: object | undefined) => old && { ...old, absence });
      done?.();
    },
  });
}

/** Field `<label>` boʻlgani uchun chiplarga toʻgʻri kelmaydi: boʻsh joyga bosilsa birinchisi tanlanib qolardi */
const Group = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-col gap-1.5">
    <span className="text-ds-sm font-semibold text-ds-ink2">{label}</span>
    {children}
  </div>
);

function TellSheet({ ahead, today, child, queryKey, onClose }: Props & { onClose: () => void }) {
  const [date, setDate] = useState(ahead.days[0] ?? "");
  const [kind, setKind] = useState<AbsenceKind>("SICK");
  const [text, setText] = useState("");
  const tell = useAbsence(queryKey, () => api.tellAbsence({ studentId: child?.id, date, kind, text: kind === "OTHER" ? text.trim() : null }), onClose);
  return (
    <Sheet open onClose={onClose} title={child ? `${child.name} darsga kela olmaydi` : "Darsga kela olmayman"}>
      <Group label="Qaysi kuni">
        <Chips label="Qaysi kuni" value={date} onChange={setDate} options={ahead.days.map((d) => ({ value: d, label: shortDay(d, today) }))} className={WRAP} />
      </Group>
      <Group label="Sababi">
        <Chips label="Sababi" value={kind} onChange={setKind} options={ABSENCE_KINDS.map((k) => ({ value: k, label: ABSENCE_LABELS[k] }))} className={WRAP} />
      </Group>
      {kind === "OTHER" && (
        <Field label="Sababini yozing">
          <Input value={text} maxLength={ABSENCE_TEXT_MAX} onChange={(e) => setText(e.target.value)} placeholder="Masalan: toʻyga ketamiz" />
        </Field>
      )}
      {tell.isError && <Note tone="bad">{errText(tell.error)}</Note>}
      <Button full disabled={tell.isPending || !date || (kind === "OTHER" && text.trim().length < 2)} onClick={() => tell.mutate(undefined)}>
        Ustozga aytish
      </Button>
    </Sheet>
  );
}

/** Darsga kelmasligini oldindan aytish: ustoz davomatida shu kuni «Sababli» boʻlib turadi, bot «nega kelmadi» deb soʻramaydi */
export function AbsenceCard(props: Props) {
  const { ahead, today, child, queryKey } = props;
  const [open, setOpen] = useState(false);
  const cancel = useAbsence(queryKey, (id: string) => api.cancelAbsence(id));
  if (!ahead.days.length && !ahead.notices.length) return null;
  const day = (d: string) => (nearDay(d, today) === "bugun" ? "Bugun" : weekdayDate(d));
  return (
    <Card flush data-testid="absence">
      <List>
        {ahead.notices.map((n) => (
          <Row
            key={n.id}
            title={day(n.date)}
            sub={`${child ? "Kelmaydi" : "Kelmaysiz"}. ${absenceWord(n)}`}
            value={
              n.canCancel ? (
                <Button variant="sec" size="sm" disabled={cancel.isPending} onClick={() => cancel.mutate(n.id)}>
                  Bekor qilish
                </Button>
              ) : undefined
            }
          />
        ))}
        {ahead.days.length > 0 && (
          <Row
            title={child ? "Darsga kela olmaydimi?" : "Darsga kela olmaysizmi?"}
            sub="Ustozga oldindan ayting"
            chevron
            onClick={() => {
              haptic();
              setOpen(true);
            }}
          />
        )}
      </List>
      {cancel.isError && (
        <div className="px-4 pb-3">
          <Note tone="bad">{errText(cancel.error)}</Note>
        </div>
      )}
      {open && <TellSheet {...props} onClose={() => setOpen(false)} />}
    </Card>
  );
}
