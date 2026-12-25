import { STAFF_ROLES, type BillingView } from "@onatili/shared";
import { Card, ErrorState, Note, PageHead, Skeleton } from "@onatili/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { InnerPage } from "../../components/InnerPage";
import { api } from "../../lib/api";
import { dayMonth, ymdOfIso } from "../../lib/dates";
import { useAuth } from "../../store/auth";
import { GroupPay, groupLine } from "./GroupPay";
import { CheckedPayments, PayStatus, PendingReceipt } from "./PayParts";
import { PlanPay } from "./PlanPay";

const perks = [
  "Barcha videodarslar va konspektlar",
  "Mavzulashtirilgan testlar",
  "Milliy sertifikat formatidagi mock imtihonlar",
  "Natijalar tahlili va statistika",
];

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
  return (
    <InnerPage back={() => navigate(-1)} testId="pay">
      <PageHead title="Toʻlov" sub={b?.offline ? groupLine(b.offline) : undefined} />
      {billing.isPending && (
        <Card aria-busy="true" aria-label="Yuklanmoqda">
          <Skeleton className="w-2/3" />
          <Skeleton className="mt-3 h-24" />
        </Card>
      )}
      {billing.isError && !b && <ErrorState text="Internetni tekshirib, qayta urinib koʻring." onRetry={() => void billing.refetch()} />}
      {b && <AccessNote />}
      {b && (b.offline ? <GroupPay o={b.offline} b={b} /> : <OnlinePay b={b} />)}
    </InnerPage>
  );
}

/** Ustoz kirishni qoʻlda ochgan yoki yopgan boʻlsa */
function AccessNote() {
  const mode = useAuth((s) => s.user?.accessMode ?? "AUTO");
  if (mode === "FREE")
    return <Card className="text-ds-sm font-semibold text-ds-brand-ink">Ustoz siz uchun barcha darslar va testlarni bepul ochib bergan.</Card>;
  if (mode === "CLOSED") return <Note tone="bad">Ustoz kirishingizni vaqtincha yopgan. Savol boʻlsa, ustozga murojaat qiling.</Note>;
  return null;
}

function OnlinePay({ b }: { b: BillingView }) {
  const isStaff = useAuth((s) => (s.user ? STAFF_ROLES.includes(s.user.role) : false));
  const auto = useAuth((s) => (s.user?.accessMode ?? "AUTO") === "AUTO");
  return (
    <>
      {b.subscription ? (
        <PayStatus status={{ tone: "ok", title: "Obunangiz faol", sub: `${b.subscription.planName}, ${dayMonth(ymdOfIso(b.subscription.endsAt))}gacha` }} />
      ) : (
        <Card>
          <ul className="flex flex-col gap-2">
            {perks.map((p) => (
              <li key={p} className="flex items-start gap-2.5 font-[550]">
                <Check size={18} strokeWidth={2.5} className="mt-0.5 flex-none text-ds-brand-ink" aria-hidden="true" /> {p}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {!auto ? null : isStaff ? (
        <Card className="text-ds-sm text-ds-ink2">Siz xodimsiz: barcha kontent obunasiz ochiq. Toʻlov formasi oʻquvchilarga koʻrinadi.</Card>
      ) : b.pending ? (
        <PendingReceipt p={b.pending}>Tasdiqlangach obuna ochiladi, botda xabar keladi.</PendingReceipt>
      ) : (
        <PlanPay b={b} />
      )}
      <CheckedPayments title="Toʻlovlar tarixi" items={b.history.filter((h) => h.status !== "PENDING")} />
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
