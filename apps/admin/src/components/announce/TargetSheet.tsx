import {
  ANNOUNCE_MODE_LABELS,
  ANNOUNCE_MODES,
  ANNOUNCE_ROLE_LABELS,
  type AnnounceAudience,
  type AnnounceMode,
  type AnnounceRole,
  STUDENT_TAG_LABELS,
  STUDENT_TAGS,
} from "@onatili/shared";
import { Button, cx, Switch } from "@onatili/ui";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { can } from "../../lib/session";
import { FOCUS, PanelSheet } from "../PanelUi";
import { PickChips, toggled } from "../PickChips";
import { nameLines, Names } from "./NameList";
import { PeoplePicker } from "./PeoplePicker";
import type { Target } from "./useTarget";

type Family = "students" | "parents" | "both";
const FAMILY: Record<Family, AnnounceRole[]> = { students: ["STUDENT"], parents: ["PARENT"], both: ["STUDENT", "PARENT"] };
const ALL = "all";
type Place = typeof ALL | `mode:${AnnounceMode}` | `group:${string}`;

const familyOf = (roles: readonly AnnounceRole[]): Family | null =>
  roles.includes("STUDENT") ? (roles.includes("PARENT") ? "both" : "students") : roles.includes("PARENT") ? "parents" : null;

/** Guruh yoki holat tanlovi: ikkalasi birga boʻlmaydi («Online» oʻquvchi guruhda emas) */
function pickPlace(a: AnnounceAudience, v: Place): Partial<AnnounceAudience> {
  // Yangi kelganlar hali guruhda ham, online ham emas: aniq joy tanlansa bu belgi maʼnosiz
  const tags = a.tags.filter((t) => t !== "NEW");
  if (v === ALL) return { groupIds: [], modes: [] };
  if (v.startsWith("mode:")) return { groupIds: [], modes: toggled(a.modes, v.slice(5) as AnnounceMode), onlyAccepted: true, tags };
  return { modes: [], groupIds: toggled(a.groupIds, v.slice(6)), onlyAccepted: true, tags };
}

/** «Kimga?»: kim, qaysi guruh, faqat kimlar. Tanlov darhol qoʻllanadi, pastda aniq soni turadi */
export function TargetSheet({ target, onClose }: { target: Target; onClose: () => void }) {
  const [people, setPeople] = useState(false);
  const { audience: a, groups } = target;
  const set = (p: Partial<AnnounceAudience>) => target.change({ audience: { ...a, ...p } });
  if (people) return <PeoplePicker target={target} onBack={() => setPeople(false)} onClose={onClose} />;

  const family = familyOf(a.roles);
  const staff = a.roles.filter((r) => r === "ASSISTANT");
  const places: Place[] = [...a.modes.map((m) => `mode:${m}` as const), ...a.groupIds.map((id) => `group:${id}` as const)];
  const tags = STUDENT_TAGS.filter((t) => t !== "DEBTOR" || can("PAYMENTS"));
  return (
    <PanelSheet title="Kimga?" onClose={onClose}>
      <PickChips
        label="Kim"
        options={[
          { value: "students", label: ANNOUNCE_ROLE_LABELS.STUDENT },
          { value: "parents", label: ANNOUNCE_ROLE_LABELS.PARENT },
          { value: "both", label: "Ikkalasi" },
          { value: "staff", label: ANNOUNCE_ROLE_LABELS.ASSISTANT },
        ]}
        selected={[...(family ? [family] : []), ...(staff.length ? ["staff" as const] : [])]}
        // Tanlangani qayta bosilsa olinadi: faqat xodimlarga yoki faqat nomma-nom yozish uchun
        onPick={(v) => set({ roles: v === "staff" ? toggled(a.roles, "ASSISTANT") : [...(v === family ? [] : FAMILY[v]), ...staff] })}
      />
      {family && (
        <>
          <PickChips<Place>
            label="Guruh"
            options={[
              { value: ALL, label: "Hammasi" },
              ...groups.map((g) => ({ value: `group:${g.id}` as const, label: g.name })),
              ...ANNOUNCE_MODES.map((m) => ({ value: `mode:${m}` as const, label: ANNOUNCE_MODE_LABELS[m] })),
            ]}
            selected={places.length ? places : [ALL]}
            onPick={(v) => set(pickPlace(a, v))}
          />
          <PickChips
            label="Faqat shular"
            options={tags.map((t) => ({ value: t, label: STUDENT_TAG_LABELS[t] }))}
            selected={a.tags}
            onPick={(t) => set({ tags: toggled(a.tags, t), ...(t === "NEW" ? { groupIds: [], modes: [] } : {}) })}
          />
          {!places.length && !a.tags.length && (
            <Switch
              label="Yangi kelganlar ham"
              result="Botga oʻzi kirgan, siz hali koʻrib chiqmagan oʻquvchilar"
              checked={!a.onlyAccepted}
              onChange={(v) => set({ onlyAccepted: !v })}
            />
          )}
        </>
      )}
      <button
        type="button"
        onClick={() => setPeople(true)}
        className={cx("flex min-h-[48px] w-full flex-none items-center justify-between gap-3 border-t border-ds-line text-left", FOCUS)}
      >
        <span>Odamni nomi bilan tanlash</span>
        <span className="flex items-center gap-1 text-ds-ink2">
          {a.userIds.length > 0 && `${a.userIds.length} kishi`}
          <ChevronRight size={18} aria-hidden="true" />
        </span>
      </button>
      <p className="rounded-ds-ctl bg-ds-gold-soft px-3.5 py-3 text-[14px] text-ds-gold-ink">
        Soat 21:00 dan keyin yozsangiz, ertalab 08:00 da yuborishni taklif qiladi.
      </p>
      <ReachFoot target={target} onClose={onClose} />
    </PanelSheet>
  );
}

/** Oynaning pastida doim turadi: nechta kishiga boradi va kim botga kirmagan */
export function ReachFoot({ target, onClose }: { target: Target; onClose: () => void }) {
  const [names, setNames] = useState(false);
  const p = target.preview;
  return (
    <div className="sticky bottom-0 -mx-4 mb-[calc(-1*max(18px,env(safe-area-inset-bottom)))] mt-auto border-t border-ds-line bg-ds-paper px-4 pb-[max(18px,env(safe-area-inset-bottom))] pt-3">
      <div className="mb-3 rounded-ds-ctl bg-ds-soft px-3.5 py-3 text-[15px]" aria-live="polite">
        {target.empty ? (
          "Kimga yuborilishini tanlang"
        ) : target.error ? (
          <span className="text-ds-pen">{target.error}</span>
        ) : !p ? (
          "Hisoblanmoqda…"
        ) : (
          <>
            <b className="font-[600]">{p.reachable} kishiga</b> boradi.{" "}
            {p.noTelegram > 0 && (
              <>
                {p.noTelegram} kishi botga kirmagan.{" "}
                <button type="button" aria-expanded={names} onClick={() => setNames(!names)} className={cx("tap font-semibold text-ds-brand-ink", FOCUS)}>
                  {names ? "Yopish" : "Kimlar?"}
                </button>
              </>
            )}
          </>
        )}
        {names && p && p.noTelegram > 0 && <Names key={p.missing.join()} lines={nameLines(p.missing)} total={p.noTelegram} />}
      </div>
      <Button full onClick={onClose}>
        Tayyor
      </Button>
    </div>
  );
}
