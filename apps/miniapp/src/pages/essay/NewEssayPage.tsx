import { formatMoney, type EssayModeName } from "@onatili/shared";
import { Button, Note, PageHead, Steps } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { Camera, Loader2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { InnerPage } from "../../components/InnerPage";
import { api } from "../../lib/api";
import { R } from "../../lib/routes";
import { haptic } from "../../lib/telegram";
import { ModeStep, SheetsStep, TopicStep } from "./NewEssaySteps";
import { TrialUsed } from "./TrialUsed";
import { useNewEssay } from "./useNewEssay";

const TITLE = ["Esse mavzusi", "Varaqlar", "Kim tekshirsin?"] as const;

function TextButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="min-h-ds-tap text-center text-ds-sm font-semibold text-ds-brand-ink" onClick={onClick}>
      {children}
    </button>
  );
}

/**
 * Yangi esse (maket ilova-04): 3 qadam. 1) mavzu, 2) varaq rasmlari (yoki matn), 3) kim tekshirsin.
 * Qoʻlyozma yoʻli: mavzu -> kamera -> yuborish. «Orqaga» avvalgi qadamga qaytaradi, mavzu va rasmlar saqlanadi.
 */
export function NewEssayPage() {
  const navigate = useNavigate();
  const from = (useLocation().state ?? {}) as { prompt?: string; mode?: EssayModeName };
  const e = useNewEssay({ prompt: from.prompt, mode: from.mode });
  // Oldingi esse mavzusi bilan kelgan (AI tekshira olmagan): mavzu tayyor, varaqlar kerak
  const [step, setStep] = useState<1 | 2 | 3>(from.prompt ? 2 : 1);
  const [openCamera, setOpenCamera] = useState(false);
  const topics = useQuery({ queryKey: ["essay-topics"], queryFn: api.essayTopics, enabled: step === 1 });
  const go = (s: 1 | 2 | 3, camera = false) => {
    haptic();
    e.setErr(null);
    setOpenCamera(camera);
    setStep(s);
  };
  // Telefonda yozgan, ustoz uchun varagʻini suratga olyapti: orqaga — «Kim tekshirsin?»ga, matni bilan
  const detour = step === 2 && e.typed && !e.textView;
  const leaveDetour = () => {
    e.setMode(null);
    go(3);
  };
  const back = () => (step === 1 ? navigate(R.essays) : detour ? leaveDetour() : setStep((step - 1) as 1 | 2));
  const pick = (m: EssayModeName) => {
    if (e.send.isPending) return;
    e.setErr(null);
    e.setMode(m);
    if (m === "TEACHER" && e.opt.teacherNeedsPhoto) go(2, true);
  };

  // Bepul AI ishlatilgan: faqat ustoz (pullik, varaq rasmi bilan) qoladi, u ham yoqilmagan bo'lsa yo'l yo'q
  const teacherOnly = !!e.cfg?.aiTrialUsed;
  if (teacherOnly && e.opt.teacherOff)
    return (
      <InnerPage back={() => navigate(R.essays)} backLabel="Esse" testId="essay-new">
        <TrialUsed />
      </InnerPage>
    );

  const price = e.cfg?.staffPreview ? null : e.cfg?.teacherPriceUzs;
  const toTeacher = price ? `Ustozga yuborish, ${formatMoney(price)}` : "Ustozga yuborish";
  const foot =
    step === 1 ? (
      <>
        <Button full disabled={!e.topicOk} onClick={() => go(2, !e.typed && e.photos.length === 0)}>
          <Camera size={20} aria-hidden="true" /> Varaqni suratga olish
        </Button>
        {!teacherOnly && (
          <p className="text-center text-ds-sm text-ds-ink2">
            Qogʻozga yozmaganmisiz?{" "}
            <button
              type="button"
              className="min-h-ds-tap font-semibold text-ds-brand-ink"
              disabled={!e.topicOk}
              onClick={() => {
                e.setTyped(true);
                go(2);
              }}
            >
              Matnni shu yerda yozish
            </button>
          </p>
        )}
      </>
    ) : step === 2 ? (
      <>
        <Button full disabled={!e.hasSheets || e.preparing} onClick={() => go(3)}>
          Davom etish
        </Button>
        {detour
          ? !e.opt.aiOff && <TextButton onClick={leaveDetour}>Rasm olmayman, AI tekshirsin</TextButton>
          : !teacherOnly && (
              <TextButton
                onClick={() => {
                  e.setTyped(!e.typed);
                  e.setErr(null);
                }}
              >
                {e.typed ? "Varaqqa yozganman: rasmini yuklayman" : "Yoki matnni telefonda yozaman"}
              </TextButton>
            )}
      </>
    ) : !e.mode && e.opt.teacherNeedsPhoto ? (
      <Button full onClick={() => pick("TEACHER")}>
        <Camera size={20} aria-hidden="true" /> Varaqni suratga olish
      </Button>
    ) : (
      <Button full disabled={!e.mode || e.send.isPending} onClick={() => e.send.mutate()}>
        {e.send.isPending && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
        {e.progress ?? (e.mode === "TEACHER" ? toTeacher : "AIʼga yuborish")}
      </Button>
    );

  return (
    <InnerPage back={back} backLabel={step === 1 ? "Esse" : "Orqaga"} foot={foot} testId="essay-new">
      <Steps total={3} current={step} label={`3 qadamdan ${step}-qadam`} />
      <PageHead title={TITLE[step - 1]} sub={step === 2 && !e.textView ? "Butun sahifa koʻrinsin, yorugʻ joyda oling" : undefined} />
      {step === 1 && <TopicStep prompt={e.prompt} onChange={e.setPrompt} topics={topics.data ?? []} />}
      {step === 2 && (
        <SheetsStep
          typed={e.textView}
          text={e.text}
          onText={e.setText}
          words={e.cleanWords}
          photos={e.photos}
          busy={e.preparing}
          openCamera={openCamera}
          onAdd={(f) => void e.addPhotos(f)}
          onRemove={e.removePhoto}
          err={e.err}
        />
      )}
      {step === 3 && e.cfg && <ModeStep cfg={e.cfg} opt={e.opt} mode={e.mode} onPick={pick} />}
      {step === 3 && e.cfgPending && <p className="text-ds-sm text-ds-ink2">Yuklanmoqda…</p>}
      {step === 3 && e.cfg?.staffPreview && <Note tone="ok">Siz xodimsiz: sinov uchun ustoz tekshiruvi toʻlovsiz.</Note>}
      {e.err && <Note tone="bad">{e.err}</Note>}
    </InnerPage>
  );
}
