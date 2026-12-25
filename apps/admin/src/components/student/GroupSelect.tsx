import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";

/** Bo'sh qiymatning ma'nosi joyiga qarab boshqacha (empty); keep: yopilgan bo'lsa ham ro'yxatda turadigan (hozirgi) guruh */
export function GroupOptions({ empty = "Guruhsiz", keep }: { empty?: string; keep?: string }) {
  const groups = useQuery({ queryKey: ["groups"], queryFn: api.groups });
  return (
    <>
      <option value="">{empty}</option>
      {groups.data
        ?.filter((g) => g.isActive || g.id === keep)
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
