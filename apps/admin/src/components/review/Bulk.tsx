import { Button, Check, cx, IconButton } from "@onatili/ui";
import { Archive, ArchiveRestore, Ban, Ellipsis } from "lucide-react";
import { useState } from "react";
import { can } from "../../lib/session";
import { AGES, type NewcomerFilter } from "../../lib/students";
import { MenuRow, PanelSheet, Select } from "../PanelUi";
import { useBulkReview } from "./actions";
import { ConfirmSheet, GroupSheet } from "./Sheets";

/** Vaqt, esse va takroriylar boʻyicha filtr */
export function Filters({ value: f, onChange }: { value: NewcomerFilter; onChange: (f: NewcomerFilter) => void }) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
      <div className="grid gap-2 min-[375px]:grid-cols-2 sm:w-[400px]">
        <Select aria-label="Oxirgi faollik" value={f.age} onChange={(e) => onChange({ ...f, age: e.target.value })}>
          {AGES.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label}
            </option>
          ))}
        </Select>
        <Select aria-label="Esse" value={f.essay} onChange={(e) => onChange({ ...f, essay: e.target.value as NewcomerFilter["essay"] })}>
          <option value="all">Esse: hammasi</option>
          <option value="yes">Essesi bor</option>
          <option value="no">Essesi yoʻq</option>
        </Select>
      </div>
      <Labeled label="Faqat takroriylar" checked={f.dupOnly} onChange={(dupOnly) => onChange({ ...f, dupOnly })} />
    </div>
  );
}

/** Katak va yonidagi yozuvi: yozuvni bossa ham belgilanadi */
function Labeled({ label, checked, onChange, className }: { label: string; checked: boolean; onChange: (on: boolean) => void; className?: string }) {
  return (
    <span className={cx("flex items-center", className)}>
      <Check label={label} checked={checked} onChange={onChange} className="-ml-2 flex-none" />
      <span aria-hidden="true" className="cursor-pointer text-[14px] font-semibold" onClick={() => onChange(!checked)}>
        {label}
      </span>
    </span>
  );
}

interface BarProps {
  /** Koʻrinib turganlar va shulardan belgilangani */
  all: string[];
  chosen: string[];
  archive: boolean;
  onPick: (ids: string[]) => void;
}

/** «Tanlash» rejimi: belgilanganlar bilan nima qilish. Pastda turadi, menyuni yopmaydi */
export function BulkBar({ all, chosen, archive, onPick }: BarProps) {
  const [dialog, setDialog] = useState<"group" | "menu" | "reject" | null>(null);
  const close = () => setDialog(null);
  const bulk = useBulkReview(() => onPick([]));
  const run = (action: "group" | "none" | "archive" | "restore" | "reject", groupId?: string) => {
    close();
    bulk.mutate({ ids: chosen, action, groupId });
  };
  const off = !chosen.length || bulk.isPending;
  const count = `${chosen.length} oʻquvchi`;
  return (
    <div className="sticky bottom-[calc(var(--tabbar-h)+var(--safe-bottom)+8px)] z-10 flex flex-col gap-1.5 rounded-ds-card bg-ds-paper p-3 shadow-[0_-4px_18px_rgb(14_28_22/0.12)] md:bottom-4">
      <Labeled
        label={chosen.length ? `Belgilandi: ${chosen.length}` : `Hammasini belgilash (${all.length})`}
        checked={all.length > 0 && chosen.length === all.length}
        onChange={(on) => onPick(on ? all : [])}
        className="ml-2"
      />
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_44px] gap-2 sm:max-w-md">
        <Button size="sm" full className="min-h-ds-tap !whitespace-normal !px-2 leading-tight" disabled={off} onClick={() => setDialog("group")}>
          Guruhga qoʻshish
        </Button>
        <Button size="sm" variant="sec" full className="min-h-ds-tap !whitespace-normal !px-2 leading-tight" disabled={off} onClick={() => run("none")}>
          Guruhsiz qoldirish
        </Button>
        <IconButton label="Belgilanganlar: yana amallar" fill disabled={off} className="disabled:opacity-45" onClick={() => setDialog("menu")}>
          <Ellipsis size={22} aria-hidden="true" />
        </IconButton>
      </div>
      {dialog === "group" && <GroupSheet who={count} onClose={close} onPick={(g) => run("group", g)} />}
      {dialog === "menu" && (
        <PanelSheet title={count} onClose={close}>
          <ul>
            <MenuRow
              Icon={archive ? ArchiveRestore : Archive}
              title={archive ? "Navbatga qaytarish" : "Arxivga olish"}
              onClick={() => run(archive ? "restore" : "archive")}
            />
            {can("STUDENT_ACCESS") && (
              <MenuRow Icon={Ban} title="Rad etish" sub="Bloklanadi: ilovani ocha olmaydi" danger onClick={() => setDialog("reject")} />
            )}
          </ul>
        </PanelSheet>
      )}
      {dialog === "reject" && (
        <ConfirmSheet
          title="Rad etilsinmi?"
          text={`${count} bloklanadi va ilovani ocha olmaydi. Keyin oʻquvchi sahifasidan blokdan chiqarish mumkin.`}
          yes="Ha, rad etish"
          busy={bulk.isPending}
          onYes={() => run("reject")}
          onClose={close}
        />
      )}
    </div>
  );
}
