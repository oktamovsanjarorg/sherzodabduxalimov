import type { StudentDetail } from "@onatili/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";
import { useUndoToast } from "../../lib/undo";
import { Empty, Modal, Spinner } from "../ui";

/** Guruhi yoʻq oʻquvchi pul toʻladi: toʻlov tarif orqali obuna sifatida yoziladi, shundan keyin u online oʻquvchi boʻladi */
export function PlanModal({ s, onClose, onDone }: { s: Pick<StudentDetail, "userId" | "name">; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const undoToast = useUndoToast();
  const plans = useQuery({ queryKey: ["plans"], queryFn: api.plans });
  const grant = useMutation({
    mutationFn: (planId: string) => api.grantSubscription({ userId: s.userId, planId, note: "Pul toʻladi deb belgilandi" }),
    onSuccess: (r) => {
      undoToast("Yozildi, obuna ochildi", () => api.undoPayment(r.paymentId), onDone);
      onDone();
      onClose();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const active = plans.data?.filter((p) => p.isActive) ?? [];
  return (
    <Modal title={`${s.name}: tarifni tanlang`} onClose={onClose}>
      <p className="mb-3 text-sm text-ink-3">Oʻquvchi guruhda emas, shuning uchun toʻlov obuna sifatida yoziladi. Guruhda oʻqisa, avval guruhga qoʻshing.</p>
      {plans.isPending && <Spinner className="text-ink-4" />}
      {plans.isError && <p className="text-sm font-semibold text-red-600">{errMsg(plans.error)}</p>}
      {plans.data && !active.length && <Empty title="Faol tarif yoʻq" hint="Avval Tariflar boʻlimida tarif qoʻshing." />}
      <div className="space-y-2">
        {active.map((p) => (
          <button key={p.id} className="btn-secondary w-full justify-between" disabled={grant.isPending} onClick={() => grant.mutate(p.id)}>
            <span>{p.name}</span>
            <span className="text-xs text-ink-3">{p.priceUzs.toLocaleString("ru-RU")} soʻm</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
