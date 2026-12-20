import { ESSAY_AI_PAUSED, NO_ESSAY_ERROR, type MyEssayDetail } from "@onatili/shared";
import { Bands, Button, Card, Note } from "@onatili/ui";
import { Camera } from "lucide-react";
import { PageFoot } from "../../components/InnerPage";
import { emptyBands } from "./trend";

/** AI tekshirmoqda: bo'sh (qalamdagi) mezon chizig'i. Sahifani yopsa ham natija botda keladi */
export function WaitingAi({ e, stuck }: { e: MyEssayDetail; stuck?: boolean }) {
  return (
    <Card className="flex flex-col items-center gap-3 text-center" role="status" aria-live="polite" data-testid="essay-waiting">
      <Bands bands={emptyBands()} ai className="w-full animate-pulse" />
      <h2 className="text-ds-h2 font-[650]">{e.pages && !e.text ? "Qoʻlyozmangiz oʻqilmoqda…" : "AI tekshirmoqda…"}</h2>
      <p className="text-ds-sm text-ds-ink2">Odatda {e.pages ? "30–60" : "10–30"} soniya. Sahifani yopsangiz ham natija bot orqali keladi.</p>
      {stuck && <Note tone="warn">Tekshiruv odatdagidan uzoq choʻzildi. Bekor qilib, qayta yuborib koʻring.</Note>}
    </Card>
  );
}

export function WaitingTeacher() {
  return (
    <Card className="flex flex-col gap-2 text-center" role="status" data-testid="essay-waiting">
      <h2 className="text-ds-h2 font-[650]">Ustoz tekshirmoqda</h2>
      <p className="text-ds-sm text-ds-ink2">Odatda 1–2 kun. Tekshirilgach bot orqali xabar keladi, natija shu yerda ham chiqadi.</p>
    </Card>
  );
}

export interface FailedActions {
  retry: () => void;
  retrying: boolean;
  retryError: string | null;
  /** Mavzu bilan yangi esse boshlash: varaqlar yangidan olinadi */
  resend: (mode?: "TEACHER") => void;
  remove: () => void;
  teacherOk: boolean;
}

/** Nega tekshirilmagani va keyingi qadam (B-07): har holatda aniq tugma bor, "Xatolik" bilan tugamaydi */
export function Failed({ e, a }: { e: MyEssayDetail; a: FailedActions }) {
  const noEssay = e.error === NO_ESSAY_ERROR;
  const paused = e.error === ESSAY_AI_PAUSED;
  return (
    <>
      {paused ? (
        <Note tone="warn" data-testid="essay-failed" data-kind="paused">
          <b>Tekshiruv kutib turibdi.</b> AI tekshiruvi vaqtincha toʻxtadi. Ustozga xabar berildi: tiklangach essengiz oʻzi qayta tekshiriladi, qayta bosish
          shart emas.
        </Note>
      ) : noEssay ? (
        <>
          <Note tone="bad" data-testid="essay-failed" data-kind="no-essay">
            <b>Rasmda esse matni koʻrinmadi.</b> Xira, boʻsh yoki boshqa narsaning rasmi boʻlishi mumkin. Bu urinish kunlik hisobga kirmadi.
          </Note>
          <Card>
            <h2 className="mb-1 text-ds-h2 font-[650]">Qanday olish kerak</h2>
            <p className="text-ds-sm text-ds-ink2">Varaq tekis yotsin, soya tushmasin, toʻrt burchagi ham koʻrinsin. Yorugʻ joyda, butun sahifani oling.</p>
          </Card>
        </>
      ) : (
        <Note tone="bad" data-testid="essay-failed" data-kind="error">
          <b>AI esseni tekshira olmadi.</b> {e.error ?? "Sabab nomaʼlum."} Essengiz saqlangan: qayta urinib koʻring yoki ustozga yuboring.
        </Note>
      )}
      {a.retryError && <Note tone="bad">{a.retryError}</Note>}
      <PageFoot>
        {noEssay ? (
          <Button full onClick={() => a.resend()}>
            <Camera size={20} aria-hidden="true" /> Qayta suratga olish
          </Button>
        ) : !paused ? (
          <Button full disabled={a.retrying} onClick={a.retry}>
            Qayta urinish
          </Button>
        ) : null}
        {a.teacherOk && !paused && (
          <Button full variant="sec" onClick={() => a.resend("TEACHER")}>
            Ustozga yuborish
          </Button>
        )}
        <Button full variant="danger" onClick={a.remove}>
          Esseni oʻchirish
        </Button>
      </PageFoot>
    </>
  );
}
