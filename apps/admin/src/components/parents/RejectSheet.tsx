import { parentOfLine, type AdminParentLink } from "@onatili/shared";
import { Button, cx, Textarea } from "@onatili/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";
import { FOCUS, PanelSheet } from "../PanelUi";

const REASONS = ["Raqam oʻquvchining oʻziniki", "Qoʻngʻiroqqa javob bermadi", "Bu odam ota-onasi emas", "Oʻquvchining boshqa akkaunti"];

/** Soʻrovni rad etish yoki tasdiqni bekor qilish: sabab oʻquvchiga boradi */
export function RejectSheet({ link, onClose }: { link: AdminParentLink; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [reason, setReason] = useState("");
  const revoke = link.status === "APPROVED";
  const reject = useMutation({
    mutationFn: () => api.rejectParent(link.id, reason),
    onSuccess: () => {
      toast("Rad etildi. Oʻquvchiga sabab yuborildi");
      void qc.invalidateQueries({ queryKey: ["parent-links"] });
      onClose();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <PanelSheet
      title={revoke ? "Tasdiqni bekor qilish" : "Soʻrovni rad etish"}
      sub={`${link.parent.name}: ${parentOfLine(link.relation, link.student)}`}
      onClose={onClose}
    >
      <p className="text-ds-ink2">Sabab oʻquvchiga yuboriladi.</p>
      <div className="flex flex-wrap gap-2">
        {REASONS.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={reason === r}
            onClick={() => setReason(r)}
            className={cx(
              "min-h-[40px] rounded-full px-3.5 py-1.5 text-left text-[14px] font-[550]",
              reason === r ? "bg-ds-deep text-white" : "bg-ds-soft",
              FOCUS,
            )}
          >
            {r}
          </button>
        ))}
      </div>
      <Textarea aria-label="Sabab" rows={2} placeholder="Yoki oʻz sababingizni yozing" value={reason} onChange={(e) => setReason(e.target.value)} />
      <Button variant="danger" full disabled={!reason.trim() || reject.isPending} onClick={() => reject.mutate()}>
        {revoke ? "Tasdiqni bekor qilish" : "Rad etish"}
      </Button>
    </PanelSheet>
  );
}
