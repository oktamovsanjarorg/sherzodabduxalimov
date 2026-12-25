import { formatSum, type AdminPayment } from "@onatili/shared";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api, errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";
import { Modal } from "../ui";

const REASONS = ["Summa toʻliq emas", "Chek oʻqilmaydi", "Pul kartaga tushmagan", "Boshqa toʻlovning cheki"];
const REVOKE_REASONS = ["Xato tasdiqlangan", "Pul qaytarildi", "Pul kartaga tushmagan", "Boshqa oʻquvchiniki"];

/** Chekni rad etish yoki tasdiqlangan toʻlovni bekor qilish (`revoke`): sabab oʻquvchiga boradi */
export function RejectModal({ p, revoke = false, onClose, onDone }: { p: AdminPayment; revoke?: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const reject = useMutation({
    mutationFn: () => (revoke ? api.revokePayment(p.id, reason.trim()) : api.rejectPayment(p.id, reason.trim())),
    onSuccess: () => {
      toast(revoke ? "Toʻlov bekor qilindi. Oʻquvchiga xabar yuborildi" : "Rad etildi. Oʻquvchiga sabab yuborildi");
      onDone();
      onClose();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <Modal
      title={revoke ? "Tasdiqlangan toʻlovni bekor qilish" : "Chekni rad etish"}
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            {revoke ? "Yopish" : "Bekor qilish"}
          </button>
          <button
            className="btn bg-red-600 text-white hover:bg-red-700"
            disabled={reason.trim().length < 3 || reject.isPending}
            onClick={() => reject.mutate()}
          >
            {revoke ? "Toʻlovni bekor qilish" : "Rad etish"}
          </button>
        </>
      }
    >
      <p className="mb-3 text-sm text-ink-2">
        <b>{p.student.name}</b> · {formatSum(p.amountUzs)} soʻm.{" "}
        {revoke
          ? p.isGroupFee
            ? "Shu chek bilan qoʻyilgan «Toʻladi» belgisi ham olib tashlanadi. Sabab oʻquvchiga yuboriladi."
            : p.plan
              ? "Shu toʻlov bilan ochilgan obuna yopiladi (keyingi toʻlangan obuna boʻlsa, u darhol boshlanadi). Sabab oʻquvchiga yuboriladi."
              : "Esse hali tekshirilmagan boʻlsa, ustoz navbatidan chiqadi va yana toʻlov kutadi. Sabab oʻquvchiga yuboriladi."
          : "Sabab oʻquvchiga bot orqali yuboriladi, u chekni qayta yuborishi mumkin."}
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        {(revoke ? REVOKE_REASONS : REASONS).map((r) => (
          <button
            key={r}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${reason === r ? "border-brand bg-brand-soft text-brand-dark" : "border-line text-ink-2 hover:bg-surface-2"}`}
            onClick={() => setReason(r)}
          >
            {r}
          </button>
        ))}
      </div>
      <textarea className="input min-h-[80px] py-2" placeholder="Sabab" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
    </Modal>
  );
}
