import type { ExternalTestDetail } from "@onatili/shared";
import { useMutation } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { ConfirmButton } from "../components/ui";
import { api, errMsg } from "../lib/api";
import { useToast } from "../lib/toast";

/**
 * «Qayta hisoblash»: test bali saqlangan javoblardan hozirgi formula bilan, umumiy ball kiritilgan esse bilan qayta
 * hisoblanadi. Hech kimning bali pasaymaydi, o'quvchilarga xabar bormaydi
 */
export function RegradeButton({ t, onDone }: { t: ExternalTestDetail; onDone: () => void }) {
  const toast = useToast();
  const run = useMutation({
    mutationFn: () => api.externalRegrade(t.id),
    onSuccess: (r) => {
      toast(r.raised ? `Qayta hisoblandi: ${r.total} oʻquvchidan ${r.raised} tasining bali oshdi` : `Qayta hisoblandi: ${r.total} oʻquvchi, ballar oʻzgarmadi`);
      onDone();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <ConfirmButton
      className="btn-secondary"
      title="Ballarni qayta hisoblash"
      label="Qayta hisoblansinmi? Ball pasaymaydi, xabar bormaydi"
      onConfirm={() => run.mutate()}
    >
      <RefreshCw size={15} className={run.isPending ? "animate-spin" : ""} /> Qayta hisoblash
    </ConfirmButton>
  );
}
