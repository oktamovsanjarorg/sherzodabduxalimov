import { placeLabel, type AdminUserRow } from "@onatili/shared";
import { cx } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, Plus, X } from "lucide-react";
import { useState } from "react";
import { api, errMsg } from "../../lib/api";
import { FOCUS, PanelSearch, PanelSheet } from "../PanelUi";
import { ReachFoot } from "./TargetSheet";
import type { Target } from "./useTarget";

/** Filtrdan tashqari, nomma-nom tanlangan odamlar */
export function PeoplePicker({ target, onBack, onClose }: { target: Target; onBack: () => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const { audience: a, names } = target;
  const term = q.trim();
  const found = useQuery({ queryKey: ["users", term], queryFn: () => api.users(term), enabled: term.length >= 2 });
  const setIds = (userIds: string[], name?: [string, string]) =>
    target.change({ audience: { ...a, userIds }, names: name ? { ...names, [name[0]]: name[1] } : names });
  return (
    <PanelSheet title="Odamni nomi bilan tanlash" onClose={onClose}>
      <button type="button" onClick={onBack} className={cx("flex min-h-[40px] flex-none items-center gap-1.5 self-start text-[15px] text-ds-brand-ink", FOCUS)}>
        <ArrowLeft size={18} aria-hidden="true" /> Guruh va belgilar
      </button>
      <PanelSearch label="Ism, @username yoki telefon" value={q} onChange={(e) => setQ(e.target.value)} />
      {a.userIds.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Tanlanganlar">
          {a.userIds.map((id) => (
            <li key={id}>
              <button
                type="button"
                aria-label={`${names[id] ?? "Tanlangan"}: olib tashlash`}
                onClick={() => setIds(a.userIds.filter((x) => x !== id))}
                className={cx("flex min-h-[40px] max-w-full items-center gap-1.5 rounded-full bg-ds-brand px-3.5 text-[15px] text-white", FOCUS)}
              >
                <span className="truncate">{names[id] ?? "Tanlangan"}</span>
                <X size={15} className="flex-none" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <ul className="min-h-[24dvh]">
        {term.length < 2 && <li className="py-2 text-[14px] text-ds-ink2">Kamida 2 harf yozing. Tanlanganlar guruh filtriga qoʻshimcha oladi.</li>}
        {found.isError && <li className="py-2 text-[14px] text-ds-pen">{errMsg(found.error)}</li>}
        {found.data?.length === 0 && <li className="py-2 text-[14px] text-ds-ink2">Topilmadi</li>}
        {found.data?.slice(0, 20).map((u) => (
          <PersonRow key={u.userId} u={u} picked={a.userIds.includes(u.userId)} onPick={() => setIds([...a.userIds, u.userId], [u.userId, u.name])} />
        ))}
      </ul>
      <ReachFoot target={target} onClose={onClose} />
    </PanelSheet>
  );
}

function PersonRow({ u, picked, onPick }: { u: AdminUserRow; picked: boolean; onPick: () => void }) {
  const place = u.role === "PARENT" ? `Ota-ona · ${u.children.join(", ")}` : placeLabel({ group: u.group, state: u.state ?? "NO_GROUP" });
  return (
    <li className="border-b border-ds-line">
      <button
        type="button"
        disabled={picked || !u.telegramLinked}
        onClick={onPick}
        className={cx("flex min-h-[56px] w-full items-center gap-3 py-2 text-left", !u.telegramLinked && "opacity-55", FOCUS)}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate font-[550]">{u.name}</span>
          <span className="block truncate text-[13px] text-ds-ink2">
            {place}
            {!u.telegramLinked && " · botga kirmagan"}
          </span>
        </span>
        {picked ? (
          <Check size={18} className="flex-none text-ds-brand-ink" aria-label="Tanlangan" />
        ) : (
          <Plus size={18} className="flex-none text-ds-ink2" aria-hidden="true" />
        )}
      </button>
    </li>
  );
}
