import {
  essayPartSent,
  testPartSent,
  type ExternalAudience,
  type ExternalNoticePart,
  type ExternalNoticeResult,
  type ExternalTestDetail,
  type SinovProgress,
} from "@onatili/shared";
import { Button, Note } from "@onatili/ui";
import { useMutation } from "@tanstack/react-query";
import { Send } from "lucide-react";
import type { ReactNode } from "react";
import { api, errMsg } from "../../lib/api";
import { fmtShortDateTime } from "../../lib/format";
import { useToast } from "../../lib/toast";

function sentText(r: ExternalNoticeResult) {
  if (r.already) return "Bu qism avval yuborilgan: xabar qayta yuborilmadi";
  if (r.students + r.parents === 0) return "Natija ochildi (xabar oladigan odam yoʻq)";
  return `Natija ochildi, xabar yuborildi: ${r.students} oʻquvchi, ${r.parents} ota-ona`;
}

/** Bitta qism: yuborilgan boʻlsa vaqti, aks holda kimga borishi va tugma */
function Part(p: {
  title: string;
  openedAt: string | null;
  sent: boolean;
  audience: ExternalAudience;
  testId: string;
  button: string;
  /** Hali yuborib boʻlmasa sababi (tugma oʻrnida) */
  wait?: string | null;
  busy: boolean;
  onSend: () => void;
  children?: ReactNode;
}) {
  const { students, parents } = p.audience;
  return (
    <div className="space-y-2 border-t border-ds-line pt-3" role="group" aria-label={p.title}>
      <h3 className="font-semibold">{p.title}</h3>
      {p.sent && p.openedAt && <Note tone="ok">Yuborilgan: {fmtShortDateTime(p.openedAt)}</Note>}
      {!p.sent && p.wait && <p className="text-ds-sm text-ds-ink2">{p.wait}</p>}
      {!p.sent && !p.wait && (
        <>
          <p className="text-ds-sm text-ds-ink2" data-testid={p.testId}>
            {p.openedAt && "Avval yuborilgan, yangi oluvchilar bor. "}
            {students} oʻquvchi va {parents} ota-onaga botda xabar boradi.
          </p>
          <Button full className="!whitespace-normal text-center" disabled={p.busy} onClick={p.onSend}>
            <Send size={16} aria-hidden="true" />
            {p.button}
          </Button>
        </>
      )}
      {p.children}
    </div>
  );
}

/**
 * 4-qadam: natijani yuborish. Test qismi va umumiy natija (yozma ish bilan) alohida, har biri bir marta:
 * yozma ish tekshirilmagani test qismini toʻsmaydi
 */
export function PublishCard({ t, p, onDone, onLink }: { t: ExternalTestDetail; p: SinovProgress; onDone: () => void; onLink: () => void }) {
  const toast = useToast();
  const send = useMutation({
    mutationFn: (part: ExternalNoticePart) => api.externalNotify(t.id, part),
    onSuccess: (r) => {
      toast(sentText(r));
      onDone();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const hasEssay = !!t.rasch;
  const graded = t.rows.some((r) => r.essayScore != null);
  const testSent = testPartSent(t);
  const essaySent = essayPartSent(t);
  return (
    <section id="sinov-elon" className="space-y-3 rounded-ds-card bg-ds-paper p-4" aria-label="Natijani yuborish">
      <h2 className="text-[17px] font-[650]">Natijani yuborish</h2>
      <p className="text-ds-sm text-ds-ink2">Natija ilovada ochiladi, botda xabar boradi. Xabarda ball yozilmaydi.</p>
      {p.unlinked > 0 && (
        <Note tone="warn">
          {p.unlinked} ta ism bogʻlanmagan: ularga xabar bormaydi.{" "}
          <button className="font-semibold underline" onClick={onLink}>
            Bogʻlash
          </button>
        </Note>
      )}
      <Part
        title={hasEssay ? "1. Test qismi" : "Test natijasi"}
        openedAt={t.publishedAt}
        sent={testSent}
        audience={t.audience}
        testId="audience"
        button="Test natijasini yuborish"
        busy={send.isPending}
        onSend={() => send.mutate("TEST")}
      />
      {hasEssay && (
        <Part
          title="2. Yozma ish va umumiy natija"
          openedAt={t.essayPublishedAt}
          sent={essaySent}
          audience={t.essayAudience}
          testId="essay-audience"
          button="Umumiy natijani yuborish"
          wait={graded ? null : "Yozma ishlar baholangach, umumiy natijani shu yerdan yuborasiz."}
          busy={send.isPending}
          onSend={() => send.mutate("ESSAY")}
        >
          {graded && p.ungraded > 0 && (
            <p className="text-ds-sm text-ds-ink2">{p.ungraded} ta yozma ish hali baholanmagan: ularning umumiy natijasini keyin yuborasiz.</p>
          )}
        </Part>
      )}
    </section>
  );
}
