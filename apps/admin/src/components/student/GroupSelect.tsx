import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";

/**
 * Guruhlar <select> ichidagi roʻyxati. Komponent emas, hook: roʻyxat keyin yuklansa, select turgan komponent qayta chizilishi shart,
 * aks holda brauzer birinchi qatorni («Guruhsiz») koʻrsatib qoladi. Bo'sh qiymatning ma'nosi joyiga qarab boshqacha (empty);
 * keep: yopilgan bo'lsa ham ro'yxatda turadigan (hozirgi) guruh.
 */
export function useGroupOptions({ empty = "Guruhsiz", keep }: { empty?: string; keep?: { id: string; name: string } | null } = {}) {
  const groups = useQuery({ queryKey: ["groups"], queryFn: api.groups });
  const list = groups.data?.filter((g) => g.isActive || g.id === keep?.id) ?? [];
  // Roʻyxat kelguncha ham oʻz guruhi koʻrinsin. Kaliti bir xil: roʻyxat kelganda <option> almashsa, brauzer tanlovni «Guruhsiz»ga tashlaydi
  const shown = keep && !list.some((g) => g.id === keep.id) ? [keep, ...list] : list;
  return (
    <>
      <option value="">{empty}</option>
      {shown.map((g) => (
        <option key={g.id} value={g.id}>
          {g.name}
        </option>
      ))}
    </>
  );
}

/** Faol guruhlar */
export function GroupSelect({ value, onChange, empty }: { value: string; onChange: (v: string) => void; empty?: string }) {
  const options = useGroupOptions({ empty });
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      {options}
    </select>
  );
}
