import { formatSum, type AdminStudent } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { api, errMsg } from "../../lib/api";
import { fmtDate as date } from "../../lib/format";
import { useToast } from "../../lib/toast";
import { useUndoToast } from "../../lib/undo";
import { Field, Modal } from "../ui";

/** Naqd toʻlagan yoki imtiyozli oʻquvchiga online obuna berish */
export function GrantModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const undoToast = useUndoToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [student, setStudent] = useState<AdminStudent | null>(null);
  const [planId, setPlanId] = useState("");
  const [note, setNote] = useState("Naqd toʻlov");
  const plans = useQuery({ queryKey: ["plans"], queryFn: api.plans });
  const active = plans.data?.filter((p) => p.isActive) ?? [];
  const found = useQuery({ queryKey: ["student-search", search], queryFn: () => api.searchStudents(search), enabled: search.trim().length >= 2 });
  const firstId = active[0]?.id;
  useEffect(() => {
    if (!planId && firstId) setPlanId(firstId);
  }, [firstId, planId]);
  const grant = useMutation({
    mutationFn: (userId: string) => api.grantSubscription({ userId, planId, note: note.trim() || null }),
    onSuccess: (r) => {
      const refresh = () =>
        ["subscriptions", "payments", "stats", "payment-insights", "month-income"].forEach((k) => void qc.invalidateQueries({ queryKey: [k] }));
      undoToast(`Obuna berildi: ${date(r.endsAt)} gacha`, () => api.undoPayment(r.paymentId), refresh);
      refresh();
      onClose();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });

  return (
    <Modal
      title="Qoʻlda obuna berish"
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            Bekor qilish
          </button>
          <button className="btn-primary" disabled={!student || !planId || grant.isPending} onClick={() => student && grant.mutate(student.userId)}>
            <Check size={16} /> Obuna berish
          </button>
        </>
      }
    >
      <p className="mb-4 text-sm text-ink-2">Naqd toʻlagan yoki imtiyozli oʻquvchilar uchun. Faol obunasi boʻlsa, uning oxiridan uzaytiriladi.</p>
      <div className="space-y-4">
        <Field label="Oʻquvchi">
          {student ? (
            <div className="flex items-center gap-2 rounded-lg border border-brand bg-brand-soft px-3 py-2">
              <span className="min-w-0 flex-1 truncate text-sm font-bold">
                {student.name} {student.username ? <span className="font-normal text-ink-3">@{student.username}</span> : null}
              </span>
              <button className="btn-ghost btn-sm" onClick={() => setStudent(null)}>
                Oʻzgartirish
              </button>
            </div>
          ) : (
            <>
              <input
                className="input"
                autoFocus
                placeholder="Ism, username yoki telefon (kamida 2 belgi)"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {found.data && (
                <div className="mt-2 max-h-56 divide-y divide-line overflow-y-auto rounded-lg border border-line">
                  {found.data.length === 0 && <p className="px-3 py-2 text-sm text-ink-3">Topilmadi</p>}
                  {found.data.map((s) => (
                    <button key={s.userId} className="block w-full px-3 py-2 text-left text-sm hover:bg-surface-2" onClick={() => setStudent(s)}>
                      <b>{s.name}</b> <span className="text-ink-3">{[s.username && `@${s.username}`, s.phone, s.groupName].filter(Boolean).join(" · ")}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </Field>
        <Field label="Tarif">
          <select className="input" value={planId} onChange={(e) => setPlanId(e.target.value)}>
            {active.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.durationDays} kun · {formatSum(p.priceUzs)} soʻm
              </option>
            ))}
          </select>
        </Field>
        <Field label="Izoh">
          <input className="input" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
