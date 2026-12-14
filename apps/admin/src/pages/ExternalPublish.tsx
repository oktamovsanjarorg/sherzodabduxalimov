import type { ExternalTestDetail } from "@onatili/shared";
import { useMutation } from "@tanstack/react-query";
import { RefreshCw, Send } from "lucide-react";
import { ConfirmButton } from "../components/ui";
import { api, errMsg } from "../lib/api";
import { useToast } from "../lib/toast";

/**
 * «E'lon qilish»: natija o'quvchi va ota-onaga shu bosilganda ochiladi (importda emas) va xabar boradi.
 * E'lon qilingandan keyin keyin bog'langan o'quvchilarga «Xabar yuborish» bo'lib qoladi
 */
export function PublishButton({ t, onDone }: { t: ExternalTestDetail; onDone: () => void }) {
  const toast = useToast();
  const waiting = t.rows.filter((r) => r.student && !r.notifiedAt).length;
  const notify = useMutation({
    mutationFn: () => api.externalNotify(t.id),
    onSuccess: (r) => {
      toast(
        r.students + r.parents
          ? `Natija ochildi, xabar yuborildi: ${r.students} o'quvchi, ${r.parents} ota-ona`
          : t.publishedAt
            ? "Hammaga allaqachon yuborilgan"
            : "Natija ochildi (xabar oladigan o'quvchi yo'q)",
      );
      onDone();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <button
      className="btn-primary"
      disabled={(!!t.publishedAt && !waiting) || notify.isPending}
      onClick={() => notify.mutate()}
      title="Natija o'quvchi va ota-onaga ochiladi. Xabarda natija bo'lmaydi: ilovani ochishga chaqiradi"
    >
      <Send size={15} /> {t.publishedAt ? "Xabar yuborish" : "E'lon qilish"}
      {waiting ? ` (${waiting})` : ""}
    </button>
  );
}

export function UnpublishedNote() {
  return (
    <p className="card border-amber-500/25 bg-amber-50 p-4 text-sm text-amber-900">
      <b>O'quvchi va ota-onalar bu natijani hali ko'rmaydi.</b> Tekshirib bo'lgach «E'lon qilish»ni bosing: natija ilovada ochiladi va topilgan o'quvchilar
      hamda ularning ota-onalariga xabar boradi.
    </p>
  );
}

/**
 * «Qayta hisoblash»: test bali saqlangan javoblardan hozirgi formula bilan, umumiy ball kiritilgan esse bilan qayta
 * hisoblanadi. Hech kimning bali pasaymaydi, o'quvchilarga xabar bormaydi
 */
export function RegradeButton({ t, onDone }: { t: ExternalTestDetail; onDone: () => void }) {
  const toast = useToast();
  const run = useMutation({
    mutationFn: () => api.externalRegrade(t.id),
    onSuccess: (r) => {
      toast(r.raised ? `Qayta hisoblandi: ${r.total} o'quvchidan ${r.raised} tasining bali oshdi` : `Qayta hisoblandi: ${r.total} o'quvchi, ballar o'zgarmadi`);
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
