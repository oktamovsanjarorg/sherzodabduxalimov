import { formatMoney, paymentText, type ChildDetail } from "@onatili/shared";
import { Button, Card, CardHead, ErrorState, Skeleton } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import { P } from "../../lib/routes";
import { PayNote, Periods, TransferCard } from "../pay/PayParts";
import { ChildSubPage, EmptyCard } from "./ChildSubPage";
import { owedPayment, paymentLine } from "./childText";

/** Qayerga toʻlash: ustoz kartasi (oʻquvchiga koʻrinadigan rekvizit). Chek botga yuboriladi: ilovadagi yozishmaga rasm qoʻyib boʻlmaydi */
function HowToPay() {
  const { data, isError, refetch } = useQuery({ queryKey: ["billing"], queryFn: api.billing });
  if (!data)
    return isError ? (
      <ErrorState text="Karta raqami yuklanmadi. Internetni tekshirib, qayta urinib koʻring." onRetry={() => void refetch()} />
    ) : (
      <Card aria-busy="true" aria-label="Yuklanmoqda">
        <Skeleton className="w-1/3" />
        <Skeleton className="mt-3 h-8" />
        <Skeleton className="mt-3 w-4/5" />
      </Card>
    );
  if (!data.card)
    return (
      <Card data-testid="pay-no-card">
        <CardHead title="Qanday toʻlash" className="!mb-1" />
        <p className="text-ds-sm text-ds-ink2">Karta raqami hali kiritilmagan. Darsda naqd toʻlang yoki ustozdan soʻrang.</p>
      </Card>
    );
  return (
    <TransferCard title="Kartaga oʻtkazish" card={data.card}>
      <p className="mt-2 text-ds-sm text-ds-ink2">Oʻtkazgach, chek rasmini Telegramdagi botga yuboring. Darsda naqd toʻlasangiz ham boʻladi.</p>
    </TransferCard>
  );
}

/** Tepadagi javob: qancha toʻlash kerak yoki qachongacha toʻlangan. Oylik narx sarlavha ostida, bu yerda takrorlanmaydi */
function Status({ payments }: { payments: ChildDetail["payments"] }) {
  const owed = owedPayment(payments);
  const text = owed && paymentText(owed);
  if (text) return <PayNote tone={owed.level === "overdue" ? "bad" : "warn"} title={text.title} sub={text.sub} data-testid="child-pay-status" />;
  const line = paymentLine(payments);
  if (!line) return null;
  const sub = payments.offline?.feeUzs ? null : line.sub;
  return (
    <Card data-testid="child-pay-status" data-tone="ok">
      <p className="text-ds-h2 font-[650]">{line.title}</p>
      {sub && <p className="text-ds-sm text-ds-ink2">{sub}</p>}
    </Card>
  );
}

const nameAndFee = (d: ChildDetail) => {
  const fee = d.payments.offline?.feeUzs;
  return fee ? `${d.name}, oyiga ${formatMoney(fee)}` : d.name;
};

/** Toʻlov: holat, ustoz kartasi, toʻlovlar tarixi va pastda ustozga yozish */
export function ChildPaymentPage() {
  const navigate = useNavigate();
  return (
    <ChildSubPage title="Toʻlov" testId="child-payment-page" sub={nameAndFee}>
      {({ payments }) => {
        const off = payments.offline;
        if (!off && !payments.subscription)
          return <EmptyCard>Toʻlov maʼlumoti yoʻq. Farzandingiz guruhga qoʻshilgach, oylik toʻlov holati shu yerda chiqadi.</EmptyCard>;
        const pays = !!off && off.feeUzs !== 0;
        return (
          <>
            <Status payments={payments} />
            {pays && <HowToPay />}
            <Periods rows={off?.history ?? []} />
            {pays && (
              <Button full variant="sec" onClick={() => navigate(P.chat)}>
                Ustozga yozish
              </Button>
            )}
          </>
        );
      }}
    </ChildSubPage>
  );
}
