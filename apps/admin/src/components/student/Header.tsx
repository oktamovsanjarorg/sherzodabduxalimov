import { formatPhone, studentCalls, type StudentCall, type StudentDetail } from "@onatili/shared";
import { Button, Tag } from "@onatili/ui";
import { Phone, Plus } from "lucide-react";
import { EditButton } from "./Info";

const letters = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => [...w][0]?.toUpperCase() ?? "")
    .join("");

/** Ism ostidagi qator: guruhi, maktabi va sinfi */
const placeOf = (s: StudentDetail) => [s.group ? s.group.name : "Online (guruhsiz)", s.info.school].filter(Boolean).join(", ");

/** Faqat odatdagidan boshqacha holatlar. Hammasi joyida boʻlsa, belgi yoʻq */
function statusTags(s: StudentDetail): { tone: "bad" | "warn" | "ok" | "mute"; label: string }[] {
  if (s.blocked) return [{ tone: "bad", label: "Bloklangan" }];
  if (s.accessMode === "CLOSED") return [{ tone: "bad", label: "Kirish yopiq" }];
  if (s.accessMode === "FREE") return [{ tone: "ok", label: "Bepul ochiq" }];
  return s.hasAccess ? [] : [{ tone: "mute", label: "Darslar yopiq" }];
}

/** calls: qoʻngʻiroq tugmalari faqat «Umumiy»da */
export function StudentHeader({ s, calls }: { s: StudentDetail; calls: boolean }) {
  const tags = statusTags(s);
  return (
    <>
      <header className="flex items-center gap-3 px-1">
        <span aria-hidden="true" className="grid size-14 flex-none place-items-center rounded-full bg-ds-soft text-[21px] font-[650] text-ds-brand-ink">
          {letters(s.name) || "?"}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="break-words font-ds-serif text-ds-h1 font-semibold tracking-[-0.01em] lg:text-ds-h1-lg">{s.name}</h1>
          <p className="break-words text-ds-sm text-ds-ink2">{placeOf(s)}</p>
          {tags.length > 0 && (
            <p className="mt-1.5 flex flex-wrap gap-1.5">
              {tags.map((t) => (
                <Tag key={t.label} tone={t.tone}>
                  {t.label}
                </Tag>
              ))}
            </p>
          )}
        </div>
      </header>
      {calls && <Calls s={s} />}
    </>
  );
}

/** Tugma kimga ekanini aytadi. Kompyuterda telefon qilib boʻlmaydi: raqamning oʻzi ham yoziladi */
function Calls({ s }: { s: StudentDetail }) {
  const { student, parents } = studentCalls(s);
  const add = "flex min-h-ds-btn flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-ds-ctl bg-ds-soft px-2 font-semibold text-ds-brand-ink";
  return (
    <div className="flex flex-wrap gap-3">
      {[...(student ? [student] : []), ...parents].map((c) => (
        <CallButton key={c.phone} c={c} />
      ))}
      {!student && (
        <EditButton s={s} className={add}>
          <Plus size={18} aria-hidden="true" /> Raqamini kiritish
        </EditButton>
      )}
      {!parents.length && (
        <EditButton s={s} addContact className={add}>
          <Plus size={18} aria-hidden="true" /> Ota-ona raqami
        </EditButton>
      )}
    </div>
  );
}

const CallButton = ({ c }: { c: StudentCall }) => (
  <Button href={`tel:${c.phone}`} data-button="" variant="sec" className="min-w-[calc(50%-6px)] flex-1 !px-2 lg:min-w-0 lg:!flex-none lg:!px-5">
    <Phone size={18} aria-hidden="true" /> {c.label}
    <span className="hidden font-normal lg:inline">{formatPhone(c.phone)}</span>
  </Button>
);
