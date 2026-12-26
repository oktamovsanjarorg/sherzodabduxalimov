import type { PartialMonth } from "@onatili/shared";
import { useMutation } from "@tanstack/react-query";
import { api, errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";

/** «Chegirma edi» (qarz yopiladi) va «kutaman» (qarzga qoʻshiladi): bir bosishda, xabardan qaytarsa boʻladi */
export function useRestKind(studentId: string, x: Pick<PartialMonth, "month" | "confirmed">, onDone: () => void) {
  const toast = useToast();
  const onError = (e: unknown) => toast(errMsg(e), "error");
  const undo = () =>
    void api
      .setRestKind({ studentId, month: x.month, kind: x.confirmed ? "WAIT" : "ASK" })
      .then(() => (toast("Qaytarildi"), onDone()))
      .catch(onError);
  return useMutation({
    mutationFn: (kind: "WAIT" | "DISCOUNT") => api.setRestKind({ studentId, month: x.month, kind }),
    onSuccess: (_, kind) => {
      toast(kind === "DISCOUNT" ? "Chegirma deb belgilandi, «Toʻlagan»ga oʻtdi" : "Qarzga qoʻshildi", "ok", { label: "Qaytarish", onClick: undo });
      onDone();
    },
    onError,
  });
}
