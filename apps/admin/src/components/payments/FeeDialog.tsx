import { formatSum } from "@onatili/shared";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api, errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";
import { Field, Modal } from "../ui";

type Kind = "GROUP" | "DISCOUNT" | "FREE";

/** Bitta o'quvchining oylik narxi: guruhniki, chegirma yoki bepul (tanish, aka-uka va h.k.) */
export function FeeDialog(p: {
  studentId: string;
  name: string;
  ownFeeUzs: number | null;
  groupFeeUzs: number | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [kind, setKind] = useState<Kind>(p.ownFeeUzs === null ? "GROUP" : p.ownFeeUzs === 0 ? "FREE" : "DISCOUNT");
  const [amount, setAmount] = useState(p.ownFeeUzs ? String(p.ownFeeUzs) : "");
  const sum = Number(amount || 0);
  const save = useMutation({
    mutationFn: () => api.setStudentFee(p.studentId, kind === "GROUP" ? null : kind === "FREE" ? 0 : sum),
    onSuccess: () => {
      toast(kind === "FREE" ? "Bepul o'quvchi deb belgilandi" : "Narx saqlandi");
      p.onDone();
      p.onClose();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const options: [Kind, string, string][] = [
    ["GROUP", "Guruh narxi", p.groupFeeUzs ? `${formatSum(p.groupFeeUzs)} so'm` : "Guruhga narx yozilmagan"],
    ["DISCOUNT", "Chegirma", "Shu o'quvchiga alohida narx"],
    ["FREE", "Bepul", "Qarzdorlarga qo'shilmaydi, eslatma bormaydi, hisobotda kutilgan pulga kirmaydi"],
  ];
  return (
    <Modal title="Oylik narxi" onClose={p.onClose}>
      <p className="mb-3 text-sm font-bold text-ink-2">{p.name}</p>
      <div className="space-y-2" role="radiogroup" aria-label="Oylik narxi">
        {options.map(([k, label, hint]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => setKind(k)}
            className={`block w-full rounded-lg border px-3 py-2.5 text-left text-sm ${kind === k ? "border-brand bg-brand-soft" : "border-line hover:bg-surface-2"}`}
          >
            <span className="block font-semibold">{label}</span>
            <span className="block text-xs text-ink-3">{hint}</span>
          </button>
        ))}
      </div>
      {kind === "DISCOUNT" && (
        <div className="mt-3">
          <Field label="Oyiga (so'm)">
            <input
              className="input tabular-nums"
              inputMode="numeric"
              autoFocus
              placeholder="Masalan: 250 000"
              value={amount ? formatSum(sum) : ""}
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 9))}
            />
          </Field>
        </div>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn-secondary" onClick={p.onClose}>
          Bekor qilish
        </button>
        <button className="btn-primary" disabled={save.isPending || (kind === "DISCOUNT" && sum < 1000)} onClick={() => save.mutate()}>
          Saqlash
        </button>
      </div>
    </Modal>
  );
}
