import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";

/** Faol guruhlar; bo'sh qiymatning ma'nosi joyiga qarab boshqacha (empty) */
export function GroupSelect({ value, onChange, empty = "Guruhsiz (online o'quvchi)" }: { value: string; onChange: (v: string) => void; empty?: string }) {
  const groups = useQuery({ queryKey: ["groups"], queryFn: api.groups });
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{empty}</option>
      {groups.data
        ?.filter((g) => g.isActive)
        .map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
    </select>
  );
}
