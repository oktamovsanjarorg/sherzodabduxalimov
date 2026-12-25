import { STAFF_ROLES, formatMoney, rejectedText, type BillingView } from "@onatili/shared";
import { Button, Card, ErrorState, PageHead, Skeleton } from "@onatili/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { InnerPage, PageFoot } from "../../components/InnerPage";
import { api } from "../../lib/api";
import { dayMonth, ymdOfIso } from "../../lib/dates";
import { useAuth } from "../../store/auth";
import { GroupPay, groupLine } from "./GroupPay";
import { CheckedPayments, PayNote, PayStatus, PendingReceipt } from "./PayParts";
import { PlanPay } from "./PlanPay";

/** Toʻlov (maket ilova-11): guruh oʻquvchisida oylik toʻlov, guruhsiz oʻquvchida tarif tanlash */
export function SubscribePage() {
  const navigate = useNavigate();
  const billing = useQuery({
    queryKey: ["billing"],
    queryFn: api.billing,
    // Chek tekshirilayotganda holatni o'zi yangilab turadi
    refetchInterval: (q) => (q.state.data?.pending ? 15_000 : false),
  });
  useSyncSubscription(billing.data);
  const b = billing.data;
  // Guruh oʻquvchisining oylik toʻlovi kirishga bogʻliq emas: unda toʻlov qismi qoladi
  const closed = useAuth((s) => s.user?.accessMode === "CLOSED") && !b?.offline;
  return (
    <InnerPage back={() => navigate(-1)} testId="pay">
      <PageHead title="Toʻlov" sub={b && headLine(b, closed)} />
      {billing.isPending && (
        <Card aria-busy="true" aria-label="Yuklanmoqda">
          <Skeleton className="w-2/3" />
          <Skeleton className="mt-3 h-24" />
        </Card>
      )}
      {billing.isError && !b && <ErrorState text="Internetni tekshirib, qayta urinib koʻring." onRetry={() => void billing.refetch()} />}
      {b && <AccessNote />}
      {b && (b.offline ? <GroupPay o={b.offline} b={b} /> : closed ? <AskTeacher /> : <OnlinePay b={b} />)}
    </InnerPage>
  );
}

/** Sahifa nomi ostida: guruh va oylik narx yoki yagona tarif */
function headLine(b: BillingView, closed: boolean) {
  if (b.offline) return groupLine(b.offline);
  const [plan, ...more] = b.plans;
  return plan && !more.length && !closed ? `${plan.name}, ${plan.durationDays} kunga ${formatMoney(plan.priceUzs)}` : undefined;
}

/** Ustoz kirishni qoʻlda ochgan yoki yopgan boʻlsa */
function AccessNote() {
  const mode = useAuth((s) => s.user?.accessMode ?? "AUTO");
  if (mode === "FREE")
    return <Card className="text-ds-sm font-semibold text-ds-brand-ink">Ustoz siz uchun barcha darslar va testlarni bepul ochib bergan.</Card>;
  if (mode === "CLOSED")
    return <PayNote tone="bad" title="Ustoz kirishingizni vaqtincha yopgan" sub="Savolingiz boʻlsa, ustozga yozing." data-testid="pay-closed" />;
  return null;
}

/** Kirishi yopilgan guruhsiz oʻquvchi: toʻlov emas, faqat ustozga yozish */
function AskTeacher() {
  const navigate = useNavigate();
  return (
    <PageFoot>
      <Button full onClick={() => navigate("/chat")}>
        Ustozga yozish
      </Button>
    </PageFoot>
  );
}

function OnlinePay({ b }: { b: BillingView }) {
  const isStaff = useAuth((s) => (s.user ? STAFF_ROLES.includes(s.user.role) : false));
  const free = useAuth((s) => s.user?.accessMode === "FREE");
  const canPay = !free && !isStaff;
  return (
    <>
      {canPay && !b.pending && b.rejected && <PayNote tone="bad" {...rejectedText(b.rejected.reviewNote)} data-testid="pay-rejected" />}
      {b.subscription && (
        <PayStatus status={{ tone: "ok", title: "Obunangiz faol", sub: `${b.subscription.planName}, ${dayMonth(ymdOfIso(b.subscription.endsAt))}gacha` }} />
      )}
      {isStaff && !free && (
        <Card className="text-ds-sm text-ds-ink2">Siz xodimsiz: barcha kontent obunasiz ochiq. Toʻlov formasi oʻquvchilarga koʻrinadi.</Card>
      )}
      {canPay && (b.pending ? <PendingReceipt p={b.pending}>Tasdiqlangach obuna ochiladi, botda xabar keladi.</PendingReceipt> : <PlanPay b={b} />)}
      <CheckedPayments
        title="Toʻlovlar tarixi"
        items={b.history.filter((h) => h.status !== "PENDING")}
        mainName={b.plans.length === 1 ? b.plans[0]?.name : undefined}
      />
    </>
  );
}

/** Obuna tasdiqlansa: "Obuna faol" belgisi va yopiq darslar darhol yangilanadi */
function useSyncSubscription(b: BillingView | undefined) {
  const qc = useQueryClient();
  const user = useAuth((s) => s.user);
  useEffect(() => {
    if (!b || !user) return;
    const prev = user.subscription?.endsAt ?? null;
    const next = b.subscription?.endsAt ?? null;
    if (prev === next) return;
    useAuth.setState({ user: { ...user, subscription: b.subscription } });
    void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "billing" });
  }, [b, user, qc]);
}
