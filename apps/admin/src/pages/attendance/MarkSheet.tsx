import { GRADE_MAX, GRADE_MIN } from "@onatili/shared";
import { Button, Chips, Field, Input, Sheet } from "@onatili/ui";
import { useState } from "react";
import type { Mark } from "./marks";

const GRADES = Array.from({ length: GRADE_MAX - GRADE_MIN + 1 }, (_, i) => GRADE_MIN + i);
const PRESENT_NOTES = ["Faol qatnashdi", "Uy vazifasi chala", "Kechikdi"];

/** Kelgan oʻquvchining bahosi va izohi (maket panel-03, «Baho va izoh»). «Tayyor» o'zgarishni qatorga qo'yadi; saqlash — pastdagi bitta tugma */
export function MarkSheet({ name, mark, onClose, onDone }: { name: string; mark: Mark; onClose: () => void; onDone: (m: Mark) => void }) {
  const [grade, setGrade] = useState(mark.grade);
  const [note, setNote] = useState(mark.note);
  return (
    <Sheet open onClose={onClose} title={name}>
      <Field label="Dars bahosi">
        <div role="radiogroup" aria-label="Dars bahosi" className="flex gap-1.5">
          {GRADES.map((g) => (
            <button
              key={g}
              type="button"
              role="radio"
              aria-checked={grade === g}
              onClick={() => setGrade(grade === g ? null : g)}
              className={`h-11 flex-1 rounded-ds-ctl text-[16px] font-semibold ${grade === g ? "bg-ds-brand text-white" : "bg-ds-well text-ds-ink"}`}
            >
              {g}
            </button>
          ))}
          <button
            type="button"
            role="radio"
            aria-checked={grade === null}
            onClick={() => setGrade(null)}
            className={`h-11 flex-[1.4] rounded-ds-ctl text-[14px] font-medium ${grade === null ? "bg-ds-soft text-ds-brand-ink" : "bg-ds-well text-ds-ink2"}`}
          >
            Bahosiz
          </button>
        </div>
      </Field>
      <Field label="Izoh (ota-onaga boradi)">
        <Chips
          label="Tayyor izohlar"
          value={PRESENT_NOTES.includes(note) ? note : ""}
          onChange={(v) => setNote(v === note ? "" : v)}
          options={PRESENT_NOTES.map((s) => ({ value: s, label: s }))}
        />
      </Field>
      <Field label="Oʻz soʻzingiz bilan">
        <Input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Masalan: esse yozmagan" />
      </Field>
      <Button full onClick={() => onDone({ ...mark, grade, note })}>
        Tayyor
      </Button>
    </Sheet>
  );
}
