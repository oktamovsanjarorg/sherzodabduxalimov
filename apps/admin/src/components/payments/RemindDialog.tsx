import { alsoRest, canRemindRest, currentMonth, formatMoney, restTotal, shortDate, type OfflineLedgerRow } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { useState } from "react";
import { api, errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";
import { Modal, Spinner } from "../ui";

/** Eslatmadan oldin: kimlarga borishi ko'rinadi, ustoz keraksizini olib tashlaydi. Bugungi qarzdorlar (vaʼda berganlarsiz) va qolgan puli kutilayotganlar */
export function RemindDialog({ groupId, onClose }: { groupId: string; onClose: () => void }) {
  const month = currentMonth();
  const ledger = useQuery({ queryKey: ["offline-ledger", groupId, month], queryFn: () => api.offlineLedger(groupId, month) });
  return (
    <Modal title="Qarzdorlarga eslatma" onClose={onClose}>
      {ledger.isPending ? (
        <Spinner className="text-ink-4" />
      ) : ledger.isError ? (
        <p className="text-sm font-semibold text-red-600">{errMsg(ledger.error)}</p>
      ) : (
        <Picker groupId={groupId} rows={ledger.data.rows.filter(canRemindRest)} onClose={onClose} />
      )}
    </Modal>
  );
}

/** Eslatma matnidagi bilan bir xil: muddati oʻtgan yoki faqat qolgani */
function owes(r: OfflineLedgerRow): string {
  const rest = restTotal(r.partials);
  if (r.state === "PAID") return `Yana ${formatMoney(rest)} qoldi`;
  const main = `${r.coveredUntil ? `${shortDate(r.coveredUntil)} gacha toʻlagan` : "Hali toʻlamagan"} · ${r.days} kun oʻtdi`;
  return rest ? `${main} · ${alsoRest(rest)}` : main;
}

function Picker({ groupId, rows, onClose }: { groupId: string; rows: OfflineLedgerRow[]; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [skip, setSkip] = useState<Set<string>>(new Set());
  const chosen = rows.filter((r) => !skip.has(r.studentId));
  const toggle = (id: string) => {
    const next = new Set(skip);
    if (!next.delete(id)) next.add(id);
    setSkip(next);
  };
  const send = useMutation({
    mutationFn: () =>
      api.remindDebtors(
        groupId,
        chosen.map((r) => r.studentId),
      ),
    onSuccess: (r) => {
      toast(`${r.students} ta oʻquvchiga eslatma yuborildi (${r.messages} ta xabar)`);
      void qc.invalidateQueries({ queryKey: ["offline-ledger"] });
      void qc.invalidateQueries({ queryKey: ["payment-insights"] });
      onClose();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  if (!rows.length) return <p className="text-sm text-ink-3">Eslatma yuboriladigan qarzdor yoʻq. Vaʼda berganlarga vaʼda kunigacha yuborilmaydi.</p>;
  return (
    <>
      <p className="mb-3 text-sm text-ink-3">
        Toʻlagan, lekin hali kiritilmagan oʻquvchi boʻlsa, belgisini olib tashlang. Xabar oʻquvchiga va ulangan ota-onasiga boradi.
      </p>
      <div className="max-h-[50dvh] divide-y divide-line overflow-y-auto rounded-lg border border-line">
        {rows.map((r) => (
          <label key={r.studentId} className="flex cursor-pointer items-center gap-3 px-3 py-2.5">
            <input type="checkbox" className="h-5 w-5 shrink-0 accent-brand" checked={!skip.has(r.studentId)} onChange={() => toggle(r.studentId)} />
            <span className="min-w-0 flex-1">
              <span className="block break-words text-sm font-semibold">{r.name}</span>
              <span className="block text-xs text-ink-3">
                {owes(r)}
                {!r.approvedParents && " · ota-ona ulanmagan"}
              </span>
            </span>
          </label>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button className="btn-secondary" onClick={onClose}>
          Bekor qilish
        </button>
        <button className="btn-primary" disabled={!chosen.length || send.isPending} onClick={() => send.mutate()}>
          <Bell size={16} /> {chosen.length} ta oʻquvchiga yuborish
        </button>
      </div>
    </>
  );
}
