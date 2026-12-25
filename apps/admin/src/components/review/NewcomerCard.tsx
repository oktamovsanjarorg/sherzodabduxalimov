import { enteredAt, formatPhone, newcomerLine, type NewcomerRow } from "@onatili/shared";
import { Button, Card, Check, cx, IconButton } from "@onatili/ui";
import { Archive, ArchiveRestore, Ban, Ellipsis, Merge, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { R } from "../../lib/routes";
import { can } from "../../lib/session";
import { FOCUS, MenuRow, PanelSheet, PersonAvatar } from "../PanelUi";
import { useReviewActions } from "./actions";
import { MergeSheet, reasonText, type Target, toTarget } from "./MergeSheet";
import { ConfirmSheet, GroupSheet } from "./Sheets";

type Dialog = "group" | "menu" | "merge" | "search" | "block" | "delete" | null;
const PARENT = { NONE: "", PENDING: "ota-ona soʻrovi kutilmoqda", APPROVED: "ota-onasi ulangan" };

/** Yangi kirgan oʻquvchi: ikki asosiy tugma, qolgani «⋯» ichida. selected: «Tanlash» rejimida (undefined — oddiy) */
export function NewcomerCard({ s, selected, onSelect }: { s: NewcomerRow; selected?: boolean; onSelect: (on: boolean) => void }) {
  const act = useReviewActions(s);
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = () => setDialog(null);
  const targets = [...s.matches.map((m) => toTarget("link", m)), ...s.duplicateOf.map((m) => toTarget("merge", m))];
  const picking = selected !== undefined;
  const contact = [s.phone && formatPhone(s.phone), s.username && `@${s.username}`, !s.nameConfirmed && "ismini hali yozmagan", PARENT[s.parentStatus]]
    .filter(Boolean)
    .join(", ");
  return (
    <Card aria-label={s.name} className={cx("flex flex-col gap-3", selected && "outline outline-2 -outline-offset-2 outline-ds-brand")}>
      <div className="flex items-center gap-3">
        {picking && <Check label={`${s.name}: belgilash`} checked={selected} onChange={onSelect} className="-m-2 flex-none" />}
        <Link to={R.student(s.studentId)} className={cx("flex min-w-0 flex-1 items-center gap-3", FOCUS)}>
          <PersonAvatar name={s.name} photoUrl={s.photoUrl} />
          <span className="min-w-0 flex-1">
            <span className="block break-words font-[650] leading-[1.3]">{s.name}</span>
            <span className="block text-ds-sm text-ds-ink2">{newcomerLine(s)}</span>
            {s.invitedGroup && (
              <span className="block break-words text-ds-sm font-semibold text-ds-brand-ink">«{s.invitedGroup.name}» guruhi havolasidan kelgan</span>
            )}
            {contact && <span className="block break-words text-ds-sm text-ds-ink2">{contact}</span>}
          </span>
        </Link>
        {!picking && (
          <IconButton label={`${s.name}: yana amallar`} className="-mr-2" onClick={() => setDialog("menu")}>
            <Ellipsis size={22} aria-hidden="true" />
          </IconButton>
        )}
      </div>
      {!picking && <SameStudent s={s} onMerge={() => setDialog("merge")} />}
      {!picking && (
        // Juda tor ekranda ikkinchi tugma pastga tushadi, yozuvi kesilmaydi
        <div className="grid grid-cols-[repeat(auto-fit,minmax(136px,1fr))] gap-2.5 sm:max-w-md">
          <Button size="sm" full className="min-h-ds-tap" disabled={act.busy} onClick={() => setDialog("group")}>
            Guruhga qoʻshish
          </Button>
          <Button size="sm" full variant="sec" className="min-h-ds-tap" disabled={act.busy} onClick={() => act.accept.mutate(null)}>
            Guruhsiz qoldirish
          </Button>
        </div>
      )}
      <Dialogs s={s} dialog={dialog} targets={targets} act={act} open={setDialog} close={close} />
    </Card>
  );
}

/** «Roʻyxatingizda shu oʻquvchi bormi?»: tizim oʻxshashini topgan, lekin qaror ustozniki */
function SameStudent({ s, onMerge }: { s: NewcomerRow; onMerge: () => void }) {
  const allowed = can("STUDENT_ACCESS");
  const rows = allowed ? [...s.matches, ...s.duplicateOf] : s.matches;
  if (!rows.length) return null;
  return (
    <div className="flex flex-col gap-2.5 rounded-ds-ctl bg-ds-gold-soft p-3.5 text-ds-gold-ink">
      <div>
        <p className="font-[650]">{s.matches.length ? "Roʻyxatingizda shu oʻquvchi bormi?" : "Bu oʻquvchi avval ham kirganmi?"}</p>
        {rows.map((m) => (
          <p key={m.studentId} className="break-words text-ds-sm">
            {[m.name, m.groupName ?? "Guruhsiz"].join(", ")}. {reasonText(m)}
          </p>
        ))}
      </div>
      {allowed && (
        <Button size="sm" full className="min-h-ds-tap sm:max-w-md" onClick={onMerge}>
          Birlashtirish
        </Button>
      )}
    </div>
  );
}

interface DialogsProps {
  s: NewcomerRow;
  dialog: Dialog;
  targets: Target[];
  act: ReturnType<typeof useReviewActions>;
  open: (d: Dialog) => void;
  close: () => void;
}
function Dialogs({ s, dialog, targets, act, open, close }: DialogsProps) {
  const who = { id: s.studentId, name: s.name, about: `Botga ${enteredAt(s.createdAt).toLowerCase()} kirgan` };
  switch (dialog) {
    case "group":
      return <GroupSheet who={s.name} invited={s.invitedGroup} onClose={close} onPick={(g) => (close(), act.accept.mutate(g))} />;
    case "merge":
      return <MergeSheet who={who} targets={targets} onClose={close} />;
    case "search":
      return <MergeSheet who={who} targets="search" onClose={close} />;
    case "block":
      return (
        <ConfirmSheet
          title="Bloklansinmi?"
          text={`${s.name} ilovani ocha olmaydi. Keyin oʻquvchi sahifasidan blokdan chiqarish mumkin.`}
          yes="Ha, bloklash"
          busy={act.busy}
          onYes={() => act.block.mutate(undefined, { onSettled: close })}
          onClose={close}
        />
      );
    case "delete":
      return (
        <ConfirmSheet
          title="Oʻchirilsinmi?"
          text={`${s.name} hamma natijasi bilan oʻchadi. 30 kun ichida «Oʻchirilganlar»dan tiklash mumkin.`}
          yes="Ha, oʻchirish"
          busy={act.busy}
          onYes={() => act.del.mutate(undefined, { onSettled: close })}
          onClose={close}
        />
      );
    case "menu":
      return <Menu s={s} act={act} open={open} close={close} />;
    default:
      return null;
  }
}

function Menu({ s, act, open, close }: Omit<DialogsProps, "dialog" | "targets">) {
  const owner = can("STUDENT_ACCESS");
  return (
    <PanelSheet title={s.name} onClose={close}>
      <ul>
        {owner && <MenuRow Icon={Merge} title="Boshqa oʻquvchi bilan birlashtirish" sub="Qidirib tanlaysiz" onClick={() => open("search")} />}
        <MenuRow
          Icon={s.archivedAt ? ArchiveRestore : Archive}
          title={s.archivedAt ? "Navbatga qaytarish" : "Arxivga olish"}
          sub={s.archivedAt ? "Yangilar yoki eskilar orasiga" : "Oʻchmaydi, istagan payt qaytarasiz"}
          onClick={() => (close(), act.archive.mutate(!s.archivedAt))}
        />
        {owner && <MenuRow Icon={Ban} title="Bloklash" sub="Begona odam boʻlsa" danger onClick={() => open("block")} />}
        {owner && <MenuRow Icon={Trash2} title="Oʻchirish" danger onClick={() => open("delete")} />}
      </ul>
    </PanelSheet>
  );
}
