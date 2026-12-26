import type { MyToday } from "@onatili/shared";
import { Card, ErrorState, Page, PageHead, Skeleton } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { useMeSync } from "../../lib/useMeSync";
import { useAuth } from "../../store/auth";
import { AbsenceCard } from "../../components/AbsenceCard";
import { LessonCard } from "./LessonCard";
import { PaymentNote } from "./PaymentNote";
import { ResultsCard } from "./ResultsCard";
import { TodayHero } from "./TodayHero";
import { TrialSteps } from "./TrialSteps";

/** Asosiy blokda koʻrsatilgan natija roʻyxatda takrorlanmaydi */
function restResults(t: MyToday) {
  const main = t.main.kind === "NEW_RESULT" ? t.main.result : null;
  return t.results.filter((r) => !(main && r.kind === main.kind && r.id === main.id));
}

/**
 * Oʻquvchi bosh sahifasi (maket ilova-02): toʻlov eslatmasi (boʻlsa), bitta asosiy ish, oxirgi dars, oxirgi natijalar.
 * Hammasi bitta javobdan (GET /me/today); oxirgi koʻrilgan holat keshdan darhol chiqadi.
 */
export function TodayPage() {
  const user = useAuth((s) => s.user);
  useMeSync();
  const q = useQuery({
    queryKey: ["today"],
    queryFn: api.today,
    // AI tekshirayotgan boʻlsa, natija kelishi bilan asosiy blok oʻzi yangilanadi
    refetchInterval: (query) => (query.state.data?.main.kind === "ESSAY_CHECKING" ? 5000 : false),
  });
  if (!user) return null;
  const t = q.data;
  const limited = user.trial.limited && user.role === "STUDENT";
  const sub = t?.group ? `${t.group.name} guruhi` : limited ? "Hozircha sinov rejimidasiz" : undefined;
  const results = t ? restResults(t) : [];

  return (
    <Page className="mx-auto w-full max-w-xl lg:max-w-5xl" data-testid="today">
      <PageHead title={`Salom, ${user.firstName}`} sub={sub} />
      {!t && q.isError && <ErrorState text="Internetni tekshirib, qayta urinib koʻring." onRetry={() => void q.refetch()} />}
      {!t && q.isPending && <Loading />}
      {t && (
        <div className="grid items-start gap-3 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-3">
            {t.payment && <PaymentNote payment={t.payment} to="/subscribe" testId="today-payment" />}
            <TodayHero today={t} user={user} />
            {limited && <TrialSteps user={user} inGroup={!!t.group} />}
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            {t.lastLesson && <LessonCard lesson={t.lastLesson} today={t.date} />}
            {t.absence && <AbsenceCard ahead={t.absence} today={t.date} queryKey={["today"]} />}
            {(results.length > 0 || t.group) && <ResultsCard results={results} today={t.date} />}
          </div>
        </div>
      )}
    </Page>
  );
}

function Loading() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Yuklanmoqda">
      <div className="flex flex-col gap-3 rounded-ds-card bg-ds-deep p-[18px]">
        <Skeleton className="w-2/5 !bg-white/25" />
        <Skeleton className="h-[26px] w-4/5 !bg-white/25" />
        <Skeleton className="h-[50px] !bg-white/25" />
      </div>
      <Card>
        <Skeleton className="w-1/3" />
        <Skeleton className="mt-3 h-[22px] w-3/5" />
        <Skeleton className="mt-2 w-4/5" />
      </Card>
    </div>
  );
}
