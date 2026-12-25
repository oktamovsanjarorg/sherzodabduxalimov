import { MERGE_REASON_LABELS, type MergeTarget, placeLabel } from "@onatili/shared";
import { Button, cx } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown } from "lucide-react";
import { useState } from "react";
import { api } from "../../lib/api";
import { FOCUS, PanelSearch, PanelSheet } from "../PanelUi";
import { useMergeAction } from "./actions";

/** Kimga qoʻshiladi. link: roʻyxatda bor, botga kirmagan; merge: botga boshqa Telegram hisobidan kirgan */
export interface Target {
  kind: "link" | "merge";
  id: string;
  name: string;
  /** «Du-Chor-Ju 14:00, davomat va toʻlovlari bor» */
  about: string;
}
export interface Newcomer {
  id: string;
  name: string;
  about: string;
  /** Standart: «Yangi kirgan» */
  label?: string;
}

const has = (m: Pick<MergeTarget, "hasAttendance" | "hasPayments">) =>
  m.hasAttendance && m.hasPayments ? "davomat va toʻlovlari bor" : m.hasAttendance ? "davomati bor" : m.hasPayments ? "toʻlovlari bor" : "";
export const toTarget = (kind: Target["kind"], m: MergeTarget): Target => ({
  kind,
  id: m.studentId,
  name: m.name,
  about: [m.groupName ?? "Guruhsiz", has(m)].filter(Boolean).join(", "),
});
/** «Ismi bir xil, telefoni bir xil» */
export const reasonText = (m: MergeTarget) => m.reasons.map((r, i) => (i ? MERGE_REASON_LABELS[r].toLowerCase() : MERGE_REASON_LABELS[r])).join(", ");

/** Birlashtirish: bir nechta mos kelsa yoki qoʻlda boʻlsa avval kim ekani tanlanadi, keyin tasdiq soʻraladi */
export function MergeSheet({ who, targets, onClose }: { who: Newcomer; targets: Target[] | "search"; onClose: () => void }) {
  const only = targets !== "search" && targets.length === 1 ? (targets[0] ?? null) : null;
  const [target, setTarget] = useState<Target | null>(only);
  const merge = useMergeAction(onClose);
  if (!target)
    return (
      <PanelSheet title="Qaysi oʻquvchi bilan?" onClose={onClose}>
        {targets === "search" ? <Find who={who} onPick={setTarget} /> : <Pick rows={targets} onPick={setTarget} />}
      </PanelSheet>
    );
  return (
    <PanelSheet title="Birlashtirilsinmi?" onClose={onClose}>
      <Side label={who.label ?? "Yangi kirgan"} name={who.name} about={who.about} />
      <ArrowDown size={20} aria-hidden="true" className="ml-1.5 flex-none text-ds-brand-ink" />
      <Side label={target.kind === "link" ? "Roʻyxatingizda" : "Oldingi Telegram hisobi"} name={target.name} about={target.about} />
      <p>Bitta oʻquvchi boʻlib qoladi. Guruhi, davomati, toʻlovi va natijalari saqlanadi.</p>
      {target.kind === "merge" && <p>Ilovaga oldingi Telegram hisobidan kiradi, yangi kirgani oʻchadi.</p>}
      <p className="text-ds-sm text-ds-pen">Keyin qaytarib boʻlmaydi</p>
      <Button full disabled={merge.isPending} onClick={() => merge.mutate({ kind: target.kind, botId: who.id, targetId: target.id })}>
        Ha, birlashtirish
      </Button>
      {!only && (
        <Button full variant="sec" onClick={() => setTarget(null)}>
          Boshqasini tanlash
        </Button>
      )}
    </PanelSheet>
  );
}

function Side({ label, name, about }: { label: string; name: string; about: string }) {
  return (
    <div className="rounded-ds-ctl border border-ds-line px-4 py-3">
      <p className="text-ds-sm font-semibold text-ds-ink2">{label}</p>
      <p className="break-words font-[650]">{name}</p>
      <p className="break-words text-ds-sm text-ds-ink2">{about}</p>
    </div>
  );
}

function Pick({ rows, onPick }: { rows: Target[]; onPick: (t: Target) => void }) {
  return (
    <ul>
      {rows.map((t) => (
        <li key={t.id} className="border-t border-ds-line">
          <button type="button" onClick={() => onPick(t)} className={cx("flex min-h-ds-row w-full flex-col justify-center py-2 text-left", FOCUS)}>
            <span className="break-words font-[650]">{t.name}</span>
            <span className="break-words text-ds-sm text-ds-ink2">{t.about}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Tizim topmasa: oʻquvchini ism yoki telefon bilan qidirib tanlash */
function Find({ who, onPick }: { who: Newcomer; onPick: (t: Target) => void }) {
  const [text, setText] = useState("");
  const q = text.trim();
  const found = useQuery({ queryKey: ["roster", "", q], queryFn: () => api.roster("", q), enabled: q.length > 1 });
  const rows = (found.data ?? [])
    .filter((r) => r.studentId !== who.id)
    .slice(0, 20)
    .map((r): Target => ({
      kind: r.telegramLinked ? "merge" : "link",
      id: r.studentId,
      name: r.name,
      about: [placeLabel(r), r.telegramLinked ? r.username && `@${r.username}` : "botga kirmagan"].filter(Boolean).join(", "),
    }));
  return (
    <>
      <p className="text-ds-ink2">{who.name} kimning oʻzi ekanini toping.</p>
      <PanelSearch label="Ism yoki telefon" autoFocus value={text} onChange={(e) => setText(e.target.value)} />
      {/* Balandligi oʻzgarmasin: yozganda oyna sakramaydi */}
      <div className="min-h-[220px]">
        <Pick rows={rows} onPick={onPick} />
        {q.length > 1 && found.data && !rows.length && <p className="py-3 text-ds-ink2">Topilmadi</p>}
      </div>
    </>
  );
}
