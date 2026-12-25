import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";

/** Bo'sh qiymatning ma'nosi joyiga qarab boshqacha (empty); current: o'quvchining hozirgi guruhi, yopilgan bo'lsa ham ro'yxatda turadi */
export function GroupOptions({ empty = "Guruhsiz", current }: { empty?: string; current?: { id: string; name: string } | null }) {
  const groups = useQuery({ queryKey: ["groups"], queryFn: api.groups });
  return (
    <>
      <option value="">{empty}</option>
      {/* Roʻyxat kelguncha ham oʻz guruhi koʻrinsin, «Guruhsiz» emas */}
      {!groups.data && current && <option value={current.id}>{current.name}</option>}
      {groups.data
        ?.filter((g) => g.isActive || g.id === current?.id)
        .map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
    </>
  );
}

/** Faol guruhlar */
export function GroupSelect({ value, onChange, empty }: { value: string; onChange: (v: string) => void; empty?: string }) {
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      <GroupOptions empty={empty} />
    </select>
  );
}
