import { formatSum, type MyToday } from "@onatili/shared";
import { Card, ErrorState, Note, Page, PageHead, Skeleton } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { AppLink } from "../../components/AppLink";
import { api } from "../../lib/api";
import { dayMonth } from "../../lib/dates";
import { useMeSync } from "../../lib/useMeSync";
import { useAuth } from "../../store/auth";
import { LessonCard } from "./LessonCard";
import { ResultsCard } from "./ResultsCard";
import { TodayHero } from "./TodayHero";
import { TrialSteps } from "./TrialSteps";

/** Asosiy blokda koʻrsatilgan natija roʻyxatda takrorlanmaydi */
function restResults(t: MyToday) {
  const main = t.main.kind === "NEW_RESULT" ? t.main.result : null;
  return t.results.filter((r) => !(main && r.kind === main.kind && r.id === main.id));
}

/** Toʻlov: faqat muddat yaqinlashsa (3 kun) yoki oʻtgan boʻlsa. Kechikkani qizil */
function PaymentNote({ payment }: { payment: NonNullable<MyToday["payment"]> }) {
  if (payment.level === "none") return null;
  const sum = payment.feeUzs ? `: ${formatSum(payment.feeUzs)} soʻm` : "";
  const text =
    payment.level === "soon" && payment.coveredUntil
      ? `Toʻlov ${dayMonth(payment.coveredUntil)}gacha${sum}.`
      : payment.level === "overdue" && payment.overdueDays
        ? `Toʻlov ${payment.overdueDays} kun kechikdi${sum}.`
        : `Toʻlov muddati keldi${sum}.`;
  return (
    <Note tone={payment.level === "overdue" ? "bad" : "warn"} data-testid="today-payment" data-level={payment.level}>
      {text} <AppLink to="/subscribe">Qanday toʻlash</AppLink>
    </Note>
  );
}

/**
 * Oʻquvchi bosh sahifasi (maket ilova-02): bitta asosiy ish, oxirgi dars, oxirgi natijalar, toʻlov muddati.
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
            <TodayHero today={t} user={user} />
            {limited && <TrialSteps user={user} />}
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            {t.lastLesson && <LessonCard lesson={t.lastLesson} today={t.date} />}
            {(results.length > 0 || t.group) && <ResultsCard results={results} today={t.date} />}
          </div>
          {/* Maketdagidek oxirida; kompyuterda chap ustun ostida */}
          {t.payment && <PaymentNote payment={t.payment} />}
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
