import { Button, cx } from "@onatili/ui";
import { Check, QrCode } from "lucide-react";
import { useState } from "react";
import { FOCUS, PanelSheet } from "../PanelUi";
import { InvitePanel, STUDENT_INVITE } from "./InvitePanel";

export interface AddedStudent {
  name: string;
  groupName: string | null;
  inviteUrl: string | null;
}

/** Oʻquvchi qoʻshildi: endi uni botga taklif qilish */
export function AddedSheet({ added, onAgain, onClose }: { added: AddedStudent; onAgain: () => void; onClose: () => void }) {
  return (
    <PanelSheet Icon={Check} title={`${added.name} qoʻshildi`} sub={added.groupName ?? "Guruhsiz"} onClose={onClose}>
      {added.inviteUrl && (
        <>
          <p>Endi uni botga taklif qiling:</p>
          <InvitePanel url={added.inviteUrl} caption="Telefon kamerasi bilan ochadi" message={STUDENT_INVITE} />
        </>
      )}
      <button type="button" onClick={onAgain} className={cx("min-h-ds-tap flex-none rounded-ds-ctl font-semibold text-ds-brand-ink", FOCUS)}>
        Yana oʻquvchi qoʻshish
      </button>
    </PanelSheet>
  );
}

/** Oʻquvchi sahifasi: havola yonidagi «QR kodni koʻrsatish» */
export function StudentQrButton({ name, place, url }: { name: string; place: string; url: string }) {
  const [open, setOpen] = useState(false);
  return (
    // Alohida blok: atrofdagi oraliq (space-y) oynaga tushib, tepasida chiziq qoldirmasin
    <div>
      <Button size="sm" variant="sec" className="min-h-ds-tap" onClick={() => setOpen(true)}>
        <QrCode size={18} aria-hidden="true" /> QR kodni koʻrsatish
      </Button>
      {open && (
        <PanelSheet title={name} sub={place} onClose={() => setOpen(false)}>
          <InvitePanel url={url} caption="Telefon kamerasi bilan ochadi" message={STUDENT_INVITE} />
        </PanelSheet>
      )}
    </div>
  );
}
