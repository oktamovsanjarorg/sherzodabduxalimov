import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";

/** Bo'sh qiymatning ma'nosi joyiga qarab boshqacha (empty); keep: yopilgan bo'lsa ham ro'yxatda turadigan (hozirgi) guruh */
export function GroupOptions({ empty = "Guruhsiz", keep }: { empty?: string; keep?: { id: string; name: string } | null }) {
  const groups = useQuery({ queryKey: ["groups"], queryFn: api.groups });
  return (
    <>
      <option value="">{empty}</option>
      {/* Roʻyxat kelguncha ham oʻz guruhi koʻrinsin, «Guruhsiz» emas */}
      {!groups.data && keep && <option value={keep.id}>{keep.name}</option>}
      {groups.data
        ?.filter((g) => g.isActive || g.id === keep?.id)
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
