import { type AdminGroup, type ChatListQuery, STUDENT_TAG_LABELS, STUDENT_TAGS } from "@onatili/shared";
import { Button, Switch } from "@onatili/ui";
import { can } from "../../lib/session";
import { PanelSheet } from "../PanelUi";
import { PickChips, toggled } from "../PickChips";

type Filter = Pick<ChatListQuery, "problems" | "groupId" | "tags">;
export const NO_FILTER: Filter = { problems: false, groupId: "", tags: [] };

/** «Muammosi borlar, Du-Chor-Ju 9:00, qarzdorlar»; filtr yoʻq boʻlsa null */
export function filterLabel(f: Filter, groups: readonly AdminGroup[]): string | null {
  const parts = [
    f.problems && "Muammosi borlar",
    f.groupId && (groups.find((g) => g.id === f.groupId)?.name ?? "Guruh"),
    ...f.tags.map((t) => STUDENT_TAG_LABELS[t]),
  ];
  return parts.filter(Boolean).join(", ") || null;
}

/** Roʻyxat filtri: muammolar, guruh va belgi. Tanlov darhol qoʻllanadi */
export function ChatFilterSheet({
  value,
  onChange,
  groups,
  onClose,
}: {
  value: Filter;
  onChange: (f: Filter) => void;
  groups: readonly AdminGroup[];
  onClose: () => void;
}) {
  const set = (p: Partial<Filter>) => onChange({ ...value, ...p });
  // Botga kirmagan odam bilan yozishma yoʻq: bu roʻyxatda u belgi maʼnosiz
  const tags = STUDENT_TAGS.filter((t) => t !== "NOT_ON_BOT" && (t !== "DEBTOR" || can("PAYMENTS")));
  return (
    <PanelSheet title="Filtr" onClose={onClose}>
      <Switch
        label="Faqat muammolar"
        result="Xabar yetmagan, botni bloklagan yoki ilovada xato chiqqan"
        checked={value.problems}
        onChange={(problems) => set({ problems })}
      />
      {groups.length > 0 && (
        <PickChips
          label="Guruh"
          options={[{ value: "", label: "Hammasi" }, ...groups.map((g) => ({ value: g.id, label: g.name }))]}
          selected={[value.groupId]}
          onPick={(groupId) => set({ groupId: groupId === value.groupId ? "" : groupId })}
        />
      )}
      <PickChips
        label="Faqat shular"
        options={tags.map((t) => ({ value: t, label: STUDENT_TAG_LABELS[t] }))}
        selected={value.tags}
        onPick={(t) => set({ tags: toggled(value.tags, t) })}
      />
      <Button full className="mt-1" onClick={onClose}>
        Tayyor
      </Button>
    </PanelSheet>
  );
}
