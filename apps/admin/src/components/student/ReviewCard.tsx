import type { StudentDetail } from "@onatili/shared";
import { useState } from "react";
import { useReviewActions } from "../review/actions";
import { GroupSheet } from "../review/Sheets";
import { Section } from "./shared";

/** Oʻzi botga kirgan, hali koʻrib chiqilmagan oʻquvchi: sahifasidan ham qabul qilish mumkin */
export function ReviewCard({ s }: { s: StudentDetail }) {
  const { accept, busy } = useReviewActions(s);
  const [open, setOpen] = useState(false);
  return (
    <Section
      title="Yangi oʻquvchi"
      hint={`${s.invitedGroup ? `«${s.invitedGroup.name}» guruhi havolasidan kelgan` : "Botga oʻzi kirgan"}. Guruhga qoʻshing yoki guruhsiz qoldiring.`}
    >
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary flex-1 sm:flex-none" disabled={busy} onClick={() => setOpen(true)}>
          Guruhga qoʻshish
        </button>
        <button className="btn-secondary flex-1 sm:flex-none" disabled={busy} onClick={() => accept.mutate(null)}>
          Guruhsiz qoldirish
        </button>
      </div>
      {open && (
        <GroupSheet
          who={s.name}
          invited={s.invitedGroup}
          onClose={() => setOpen(false)}
          onPick={(g) => {
            setOpen(false);
            accept.mutate(g);
          }}
        />
      )}
    </Section>
  );
}
