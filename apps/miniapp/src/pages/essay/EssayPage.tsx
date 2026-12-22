import { formatWhen } from "@onatili/shared";
import { Button, Card, ErrorState, PageHead, Skeleton } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { InnerPage, PageFoot } from "../../components/InnerPage";
import { api } from "../../lib/api";
import { R } from "../../lib/routes";
import { EssayDraft } from "./EssayDraft";
import { EssayPay } from "./EssayPay";
import { EssayResult } from "./EssayResult";
import { SheetsSection } from "./EssaySheets";
import { Failed, WaitingAi, WaitingTeacher } from "./EssayStates";
import { useEssayActions } from "./useEssayActions";

/** Uzun mavzu (iqtibos bilan, 1000 belgigacha) sarlavha bo'lmaydi: sarlavha "Esse", mavzu kartada */
const LONG = 110;

/**
 * Bitta esse (maket ilova-05, 06): holatga qarab kutish, xato, toʻlov yoki natija.
 * Kutayotganda oʻzi yangilanadi; xatoda har doim keyingi qadam bor (B-07).
 */
export function EssayPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const q = useQuery({
    queryKey: ["essay", id],
    queryFn: () => api.essay(id),
    // AI tekshirayotganda yoki to'lov/ustoz kutilayotganda o'zi yangilanadi
    refetchInterval: (s) => {
      const st = s.state.data?.status;
      return st === "AI_CHECKING" ? 4000 : st === "SUBMITTED" || (st === "AWAITING_PAYMENT" && s.state.data?.payment?.status === "PENDING") ? 20_000 : false;
    },
    // Oyna orqaga o'tganda so'rov to'xtaydi: qaytganda darhol yangilansin
    refetchOnWindowFocus: "always",
  });
  const cfg = useQuery({ queryKey: ["essay-config"], queryFn: api.essayConfig });
  const e = q.data;
  // Sinov ishlatilgan: «Ustozga yuborish» rad etiladi, shuning uchun taklif ham qilinmaydi
  const teacherPrice = cfg.data?.trialUsed ? null : (cfg.data?.teacherPriceUzs ?? null);
  const a = useEssayActions(e, !!teacherPrice || !!cfg.data?.staffPreview);
  // "Juda uzoq" faqat serverdan hozirgina kelgan javob bo'yicha: eski keshdagi AI_CHECKING tekshiruv tugamagan degani emas
  const stuck =
    e?.status === "AI_CHECKING" && !q.isFetching && Date.now() - q.dataUpdatedAt < 30_000 && Date.now() - new Date(e.createdAt).getTime() > 20 * 60_000;
  const graded = e?.status === "AI_CHECKED" || e?.status === "REVIEWED";
  // Belgilar: ustoz belgilagan bo'lsa ustozniki, aks holda AI belgilari (taxminiy)
  const teacherAnno = e?.annotations?.pages.some((p) => p.strokes.length || p.marks.length) ? e.annotations : null;
  const aiAnno = e?.reviews.find((r) => r.source === "AI")?.annotations;
  const anno = teacherAnno ?? (aiAnno?.pages.some((p) => p.marks.length) ? aiAnno : null);
  const long = !!e && e.prompt.length > LONG;

  return (
    <InnerPage back={() => navigate(R.essays)} backLabel="Esse" testId="essay">
      {q.isPending && (
        <Card aria-busy="true" aria-label="Yuklanmoqda">
          <Skeleton className="w-1/2" />
          <Skeleton className="mt-3 h-24" />
        </Card>
      )}
      {q.isError && !e && <ErrorState text="Internetni tekshirib, qayta urinib koʻring." onRetry={() => void q.refetch()} />}
      {e && (
        <>
          <PageHead
            title={long ? "Esse" : e.prompt}
            sub={`${e.mode === "AI" ? "AI" : "Ustoz"} tekshiruvi, ${formatWhen(Date.parse(e.createdAt)).toLowerCase()}${e.pages ? `, ${e.pages} varaq` : ""}`}
          />
          {long && (
            <Card>
              <p className="whitespace-pre-line break-words text-ds-sm">{e.prompt}</p>
            </Card>
          )}
          {e.status === "DRAFT" && <EssayDraft e={e} onChange={a.set} />}
          {e.status === "AWAITING_PAYMENT" && <EssayPay e={e} onChange={() => void q.refetch()} />}
          {e.status === "SUBMITTED" && <WaitingTeacher />}
          {e.status === "AI_CHECKING" && <WaitingAi e={e} stuck={stuck} />}
          {e.status === "AI_FAILED" && <Failed e={e} a={a.failed} />}
          {graded && <EssayResult e={e} teacherPrice={teacherPrice} onToTeacher={() => a.failed.resend("TEACHER")} />}
          {e.status !== "DRAFT" && <SheetsSection id={e.id} pages={e.pages} anno={graded ? anno : null} source={teacherAnno ? "TEACHER" : "AI"} />}
          {e.status === "AI_CHECKING" && (
            <PageFoot>
              <Button full variant="sec" disabled={a.cancelling} onClick={a.cancel}>
                Bekor qilish
              </Button>
              {a.cancelError && <p className="text-center text-ds-sm text-ds-pen">{a.cancelError}</p>}
            </PageFoot>
          )}
          {e.mode === "AI" && e.text && graded && (
            <Card>
              <details>
                <summary className="min-h-ds-tap cursor-pointer text-ds-h2 font-[650]">{e.pages ? "AI qoʻlyozmadan oʻqigan matn" : "Yuborilgan matn"}</summary>
                {e.pages > 0 && <p className="mt-2 text-ds-xs text-ds-ink2">[?]: AI oʻqiy olmagan soʻz. Bunday soʻzlar xato hisoblanmaydi.</p>}
                <p className="mt-2 whitespace-pre-wrap text-ds-sm">{e.text}</p>
              </details>
            </Card>
          )}
          {(e.status === "DRAFT" || (e.status === "AWAITING_PAYMENT" && e.payment?.status !== "PENDING")) && (
            <Button full variant="danger" disabled={a.deleting} onClick={a.remove}>
              Esseni oʻchirish
            </Button>
          )}
        </>
      )}
    </InnerPage>
  );
}
