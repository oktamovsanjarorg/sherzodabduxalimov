import { currentMonth, followUpLine, formatPhone, type FollowUpView, type StudentCall } from "@onatili/shared";
import { Button, Field, Sheet, Textarea } from "@onatili/ui";
import { useMutation } from "@tanstack/react-query";
import { Phone, X } from "lucide-react";
import { useState } from "react";
import { api, errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";
import { useUndoToast } from "../../lib/undo";
import type { Debtor } from "./NotPaidSheet";
import { SheetTitle } from "./SheetTitle";

interface Props {
  who: Debtor;
  onClose: () => void;
  onDone: () => void;
}
const CALL_NOTES = ["Koʻtarmadi", "Telefoni oʻchirilgan", "Keyinroq toʻlaydi"];
const REASONS = ["Maosh olgach toʻlaydi", "Puli yoʻq", "Kasal boʻlgan"];

/** Raqam bosilsa telefon teriladi, qaytgach natijasi shu oynada yoziladi */
export function CallStep({ who, parents, onClose, onDone }: Props & { parents: StudentCall[] }) {
  const calls = [...(who.phone ? [{ label: "Oʻquvchiga", phone: who.phone }] : []), ...parents];
  return (
    <Sheet open onClose={onClose} title={<SheetTitle sub={who.name}>Qoʻngʻiroq qilish</SheetTitle>}>
      <ul className="flex flex-col gap-2">
        {calls.map((c) => (
          <li key={c.phone}>
            <a
              href={`tel:${c.phone}`}
              data-button=""
              className="flex min-h-[48px] items-center gap-2 rounded-ds-ctl bg-ds-soft px-3 text-[15px] font-semibold text-ds-brand-ink"
            >
              <Phone size={19} aria-hidden="true" className="flex-none" />
              <span className="min-w-0 flex-1">{c.label}</span>
              <span className="whitespace-nowrap">{formatPhone(c.phone)}</span>
            </a>
          </li>
        ))}
      </ul>
      <NoteForm
        who={who}
        kind="CALL"
        label="Nima dedi?"
        quick={CALL_NOTES}
        placeholder="Yozish shart emas"
        button="Qoʻngʻiroq qildim"
        onClose={onClose}
        onDone={onDone}
      />
    </Sheet>
  );
}

export function ReasonStep({ who, notes, onClose, onDone }: Props & { notes: FollowUpView[] }) {
  return (
    <Sheet open onClose={onClose} title={<SheetTitle sub={who.name}>Nega toʻlamadi?</SheetTitle>}>
      <NoteForm
        who={who}
        kind="REASON"
        label="Sababi"
        quick={REASONS}
        placeholder="Masalan: maosh olgach toʻlaymiz dedi"
        button="Saqlash"
        onClose={onClose}
        onDone={onDone}
      />
      <Past notes={notes} onDone={onDone} />
    </Sheet>
  );
}

interface FormProps extends Props {
  kind: "CALL" | "REASON";
  label: string;
  quick: string[];
  placeholder: string;
  button: string;
}
function NoteForm({ who, kind, label, quick, placeholder, button, onClose, onDone }: FormProps) {
  const toast = useToast();
  const undoToast = useUndoToast();
  const [note, setNote] = useState("");
  const save = useMutation({
    mutationFn: () => api.addFollowUp({ studentId: who.studentId, month: currentMonth(), kind, note: note.trim() || null }),
    onSuccess: (r) => {
      undoToast("Yozib qoʻyildi", () => api.removeFollowUp(r.id), onDone);
      onDone();
      onClose();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <>
      <Field label={label}>
        <Textarea rows={2} maxLength={500} value={note} placeholder={placeholder} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="flex flex-wrap gap-2">
        {quick.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={note === t}
            onClick={() => setNote(note === t ? "" : t)}
            className="min-h-10 rounded-ds-ctl border-[1.5px] border-ds-line px-3 text-ds-sm font-semibold aria-pressed:border-ds-brand-ink aria-pressed:bg-ds-soft"
          >
            {t}
          </button>
        ))}
      </div>
      <Button full disabled={save.isPending || (kind === "REASON" && !note.trim())} onClick={() => save.mutate()}>
        {button}
      </Button>
    </>
  );
}

/** Oldingi yozuvlar; xato yozilgani olib tashlanadi (bot eslatmasi qoladi) */
function Past({ notes, onDone }: { notes: FollowUpView[]; onDone: () => void }) {
  const toast = useToast();
  const remove = useMutation({
    mutationFn: (id: string) => api.removeFollowUp(id),
    onSuccess: () => (toast("Yozuv olib tashlandi"), onDone()),
    onError: (e) => toast(errMsg(e), "error"),
  });
  if (!notes.length) return null;
  return (
    <ul aria-label="Oldingi yozuvlar" className="flex flex-col divide-y divide-ds-line">
      {notes.map((n) => {
        const { day, text } = followUpLine(n);
        return (
          <li key={n.id} className="flex items-center gap-2 py-1.5 text-ds-sm">
            <span className="min-w-0 flex-1 break-words">
              <span className="text-ds-ink2">{day}:</span> {text}
            </span>
            {n.kind !== "BOT" && (
              <button
                type="button"
                aria-label={`Olib tashlash: ${day}, ${text}`}
                disabled={remove.isPending}
                onClick={() => remove.mutate(n.id)}
                className="grid size-10 flex-none place-items-center rounded-ds-ctl text-ds-ink2"
              >
                <X size={17} aria-hidden="true" />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
