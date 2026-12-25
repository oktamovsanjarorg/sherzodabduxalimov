import type { Me, MyToday, TodayResult } from "@onatili/shared";
import { Bands, Button, fmtScore, Grade, Hero, Score } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { Camera } from "lucide-react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import { R } from "../../lib/routes";
import { haptic } from "../../lib/telegram";
import { stepsDone } from "./TrialSteps";

const Sub = ({ children }: { children: ReactNode }) => <p className="text-ds-sm text-ds-on-deep">{children}</p>;
const Title = ({ children }: { children: ReactNode }) => <p className="font-ds-serif text-[23px] font-semibold leading-[1.2]">{children}</p>;

/** Bugun yana nechta bepul AI tekshiruv borligi; AI oʻchiq boʻlsa hech narsa */
function aiLeftText(essay: MyToday["essay"]): string | null {
  if (essay.aiLeft === null || essay.trialUsed) return null;
  if (essay.aiLeft === 0) return `Bugungi bepul tekshiruvlar tugadi. Ertaga yana ${essay.aiDailyLimit} ta boʻladi`;
  return essay.sentToday ? `Bugun yana ${essay.aiLeft} ta bepul tekshiruv bor` : `Bugun ${essay.aiLeft} ta bepul tekshiruv bor`;
}

/**
 * "Bugun"ning yagona toʻq yashil bloki: bitta asosiy ish (GET /me/today, main).
 * Tartibni server belgilaydi: tekshirilayotgan esse, yangi natija, esse yozish, bugun yuborilgan esse.
 */
export function TodayHero({ today, user }: { today: MyToday; user: Me }) {
  const navigate = useNavigate();
  const go = (to: string) => () => {
    haptic();
    navigate(to);
  };
  const { main, essay } = today;
  const send = (
    <Button full onClick={go(R.essayNew)}>
      <Camera size={20} aria-hidden="true" />
      Esse yuborish
    </Button>
  );

  if (main.kind === "NEW_RESULT") return <ResultHero result={main.result} open={go} />;
  if (main.kind === "ESSAY_CHECKING")
    return (
      <Hero data-testid="today-hero" data-kind={main.kind}>
        <Sub>AI essengizni tekshirmoqda, odatda 1 daqiqa</Sub>
        <Title>{main.prompt}</Title>
        <Button full onClick={go(R.essay(main.essayId))}>
          Holatini koʻrish
        </Button>
      </Hero>
    );
  if (main.kind === "ESSAY_DONE") {
    const left = aiLeftText(essay);
    return (
      <Hero data-testid="today-hero" data-kind={main.kind}>
        <Sub>{main.atTeacher ? "Essengiz ustozda, tekshirilgach xabar keladi" : "Bugun esse yubordingiz"}</Sub>
        <Title>{main.prompt}</Title>
        <Button full onClick={go(R.essay(main.essayId))}>
          {main.atTeacher ? "Esseni ochish" : "Natijani ochish"}
        </Button>
        {essay.aiLeft !== 0 && !essay.trialUsed && (
          <Button full variant="sec" onClick={go(R.essayNew)}>
            Yana esse yuborish
          </Button>
        )}
        {left && <Sub>{left}</Sub>}
      </Hero>
    );
  }
  // Cheklangan rejim (yangi oʻquvchi): bitta bepul tekshiruv
  if (user.trial.limited) {
    const used = essay.trialUsed;
    return (
      <Hero data-testid="today-hero" data-kind="TRIAL">
        <Sub>{used ? "Bepul tekshiruvingizni ishlatdingiz" : "Bitta bepul tekshiruvingiz bor"}</Sub>
        <Title>
          {!used
            ? "Birinchi essengizni yuboring: 12 band boʻyicha baho va maslahat olasiz"
            : stepsDone(user)
              ? "Toʻlov tasdiqlangach yana esse yubora olasiz"
              : "Yana bepul esse yuborish uchun pastdagi qadamlarni bajaring"}
        </Title>
        {used ? (
          <Button full onClick={go(R.essays)}>
            Essemni ochish
          </Button>
        ) : (
          send
        )}
      </Hero>
    );
  }
  const left = aiLeftText(essay);
  return (
    <Hero data-testid="today-hero" data-kind={main.kind}>
      <Sub>Bugun hali esse yubormadingiz</Sub>
      <Title>{essay.aiLeft === null ? "Essengizni yozing va varaqni suratga oling" : "Varaqni suratga oling, AI 1 daqiqada baholaydi"}</Title>
      {send}
      {left && <Sub>{left}</Sub>}
    </Hero>
  );
}

/** Yangi natija: ustoz bahosi (siyohda, 12 band bilan) yoki eʼlon qilingan sinov */
function ResultHero({ result, open }: { result: TodayResult; open: (to: string) => () => void }) {
  const isEssay = result.kind === "ESSAY";
  // 12 band esse roʻyxatida keladi ("Esse" tabi bilan bitta soʻrov)
  const essays = useQuery({ queryKey: ["essays"], queryFn: api.essays, enabled: isEssay });
  if (!isEssay)
    return (
      <Hero data-testid="today-hero" data-kind="NEW_TEST">
        <Sub>{result.testOnly ? "Sinovning test qismi natijasi chiqdi" : "Sinov natijasi eʼlon qilindi"}</Sub>
        <div className="flex items-center gap-3">
          {result.grade && <Grade value={result.grade} />}
          <p className="font-ds-serif text-[50px] font-semibold leading-none tracking-[-0.01em]">
            {result.scaledScore !== null ? fmtScore(result.scaledScore) : `${Math.round(result.percent)}%`}
          </p>
        </div>
        <p>
          {result.title}: {result.participants} kishidan {result.rank}-oʻrin
        </p>
        <Button full onClick={open(R.test(result.id))}>
          Natijani ochish
        </Button>
      </Hero>
    );
  const bands = essays.data?.find((e) => e.id === result.id)?.bands ?? [];
  return (
    <Hero data-testid="today-hero" data-kind="NEW_ESSAY">
      <Sub>Ustoz essengizni tekshirdi</Sub>
      <Score value={result.score} max={result.max} size="xl" className="self-start" />
      <Bands bands={bands} />
      <p>{result.title}</p>
      <Button full onClick={open(R.essay(result.id))}>
        Bahoni ochish
      </Button>
    </Hero>
  );
}
