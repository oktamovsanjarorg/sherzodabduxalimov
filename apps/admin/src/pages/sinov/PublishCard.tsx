import type { ExternalTestDetail, SinovProgress } from "@onatili/shared";
import { Button, Note } from "@onatili/ui";
import { useMutation } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { useState } from "react";
import { api, errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";

/**
 * 4-qadam: eʼlon. Tugma qancha ish qolganini aytadi; kimga xabar borishi eʼlondan oldin koʻrinadi.
 * Yozma ish baholanmagan boʻlsa «baribir» alohida, ikki bosqichli tasdiq bilan
 */
export function PublishCard({ t, p, onDone, onLink }: { t: ExternalTestDetail; p: SinovProgress; onDone: () => void; onLink: () => void }) {
  const toast = useToast();
  const [ask, setAsk] = useState(false);
  const { students, parents } = t.audience;
  const send = useMutation({
    mutationFn: () => api.externalNotify(t.id),
    onSuccess: (r) => {
      setAsk(false);
      toast(
        r.students + r.parents
          ? `Natija ochildi, xabar yuborildi: ${r.students} oʻquvchi, ${r.parents} ota-ona`
          : "Natija ochildi (xabar oladigan oʻquvchi yoʻq)",
      );
      onDone();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const blocked = p.ungraded > 0;
  const sent = !!t.publishedAt && students === 0;
  return (
    <section id="sinov-elon" className="space-y-3 rounded-ds-card bg-ds-paper p-4" aria-label="Eʼlon">
      <h2 className="text-[17px] font-[650]">Eʼlon qilish</h2>
      {sent ? (
        <Note tone="ok">Hammaga xabar yuborilgan.</Note>
      ) : (
        <p className="text-ds-sm text-ds-ink2" data-testid="audience">
          {t.publishedAt ? "Xabar yuborilsa" : "Eʼlon qilinganda"} {students} oʻquvchi va {parents} ota-onaga botda xabar boradi.
          {!t.publishedAt && " Natija ilovada shu paytda ochiladi, xabarda natija boʻlmaydi."}
        </p>
      )}
      {p.unlinked > 0 && !sent && (
        <Note tone="warn">
          {p.unlinked} ta ism bogʻlanmagan: ularga xabar bormaydi.{" "}
          <button className="font-semibold underline" onClick={onLink}>
            Bogʻlash
          </button>
        </Note>
      )}
      {!sent && (
        <>
          <Button
            full
            className="!whitespace-normal text-center"
            disabled={blocked || send.isPending || (!students && !!t.publishedAt)}
            onClick={() => send.mutate()}
          >
            <Send size={16} aria-hidden="true" />
            {blocked ? `Avval ${p.ungraded} ta yozma ishni baholang` : t.publishedAt ? `Xabar yuborish (${students})` : "Eʼlon qilish"}
          </Button>
          {blocked &&
            (ask ? (
              <div className="space-y-2">
                <Note tone="bad">
                  {p.ungraded} kishining yozma ishi baholanmagan: ular natijani yozma ishsiz koʻradi. Keyin ball qoʻyilsa, natija yangilanadi, lekin yangi xabar
                  bormaydi.
                </Note>
                <div className="flex gap-2">
                  <Button variant="danger" disabled={send.isPending} onClick={() => send.mutate()}>
                    Ha, eʼlon qilish
                  </Button>
                  <Button variant="sec" onClick={() => setAsk(false)}>
                    Bekor qilish
                  </Button>
                </div>
              </div>
            ) : (
              <Button full variant="sec" className="!whitespace-normal text-center" onClick={() => setAsk(true)}>
                Baribir eʼlon qilish ({p.ungraded} kishiga yozma ishsiz)
              </Button>
            ))}
        </>
      )}
    </section>
  );
}
