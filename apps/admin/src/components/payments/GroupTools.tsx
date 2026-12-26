import { formatWhen, type OfflineLedger } from "@onatili/shared";
import { Button } from "@onatili/ui";
import { Bell } from "lucide-react";
import { useState } from "react";
import { GroupFeeEditor } from "./GroupFeeEditor";
import { RemindDialog } from "./RemindDialog";

/** Bitta guruh tanlanganda: oylik narxi va qarzdorlarga eslatma */
export function GroupTools({ ledger, remindable, onSaved }: { ledger: OfflineLedger; remindable: number; onSaved: () => void }) {
  const [reminding, setReminding] = useState(false);
  const g = ledger.group;
  return (
    <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
      <GroupFeeEditor groupId={g.id} fee={g.ownFeeUzs} defaultFee={g.defaultFeeUzs} onSaved={onSaved} />
      {remindable > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Button size="sm" variant="sec" className="!bg-ds-paper" onClick={() => setReminding(true)}>
            <Bell size={17} aria-hidden="true" /> {remindable} qarzdorga eslatish
          </Button>
          {ledger.lastReminderAt && <span className="text-ds-sm text-ds-ink2">Oxirgisi: {formatWhen(new Date(ledger.lastReminderAt).getTime())}</span>}
        </div>
      )}
      {reminding && <RemindDialog groupId={g.id} onClose={() => setReminding(false)} />}
    </div>
  );
}
