import { placeLabel, type RosterRow, type StudentDetail } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Merge as MergeIcon } from "lucide-react";
import { useState } from "react";
import { api, errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";
import { SearchBox } from "../ui";
import { Section } from "./shared";

/**
 * Bitta o'quvchining ikkinchi Telegram hisobi (masalan, boshqa telefondan kirgan) shu hisobga qo'shiladi:
 * natijalar, davomat, to'lovlar va ota-onalar bir joyda bo'ladi. Faqat ega; qaytarib bo'lmaydi.
 */
export function StudentMerge({ s }: { s: StudentDetail }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [q, setQ] = useState(s.name.split(" ")[0] ?? "");
  const [pick, setPick] = useState<RosterRow | null>(null);
  const rows = useQuery({ queryKey: ["roster", "", q], queryFn: () => api.roster("", q), enabled: q.trim().length > 1 });
  const others = (rows.data ?? []).filter((r) => r.telegramLinked && r.studentId !== s.studentId);
  const merge = useMutation({
    mutationFn: (dropId: string) => api.mergeStudent(s.studentId, dropId),
    onSuccess: (r) => {
      toast(`${r.name} hisobi qoʻshildi`);
      setPick(null);
      qc.invalidateQueries({ queryKey: ["student", s.studentId] });
      qc.invalidateQueries({ queryKey: ["roster"] });
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <Section
      title="Ikkinchi Telegram hisobini qoʻshish"
      hint="Oʻquvchi boshqa telefondan ham kirgan boʻlsa: oʻsha hisobdagi natijalar, davomat, toʻlovlar va ota-onalar shu hisobga oʻtadi. Ikkinchi hisob oʻchadi."
    >
      <SearchBox value={q} onChange={setQ} placeholder="Ism, @username yoki telefon" />
      <ul className="mt-2 divide-y divide-line">
        {others.slice(0, 8).map((r) => (
          <li key={r.studentId} className="flex items-center gap-3 py-2 text-sm">
            <span className="min-w-0 flex-1 break-words">
              <b>{r.name}</b>
              {r.username && <span className="text-ink-3"> @{r.username}</span>}
              <span className="block text-xs text-ink-3">{placeLabel(r)}</span>
            </span>
            <button className="btn-secondary btn-sm" onClick={() => setPick(r)}>
              Tanlash
            </button>
          </li>
        ))}
      </ul>
      {pick && (
        <div className="mt-3 rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm">
          <p>
            <b>{pick.name}</b> hisobidagi hamma narsa <b>{s.name}</b> ga oʻtadi va u hisob oʻchadi. Qaytarib boʻlmaydi.
          </p>
          <div className="mt-2 flex gap-2">
            <button className="btn-danger btn-sm" disabled={merge.isPending} onClick={() => merge.mutate(pick.studentId)}>
              <MergeIcon size={13} /> Qoʻshish
            </button>
            <button className="btn-secondary btn-sm" onClick={() => setPick(null)}>
              Bekor qilish
            </button>
          </div>
        </div>
      )}
    </Section>
  );
}
