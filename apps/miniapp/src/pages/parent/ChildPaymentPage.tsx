import { formatCard, formatSum, type ChildDetail } from "@onatili/shared";
import { Button, Card, CardHead, List, Note, Row } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import { dayMonth } from "../../lib/dates";
import { P } from "../../lib/routes";
import { hapticResult } from "../../lib/telegram";
import { ChildSubPage, EmptyCard } from "./ChildSubPage";
import { paymentLine } from "./childText";

/** Qanday toʻlash: ustoz kartasi (oʻquvchiga koʻrinadigan rekvizit) va chekni ustozga yuborish */
function HowToPay() {
  const navigate = useNavigate();
  const billing = useQuery({ queryKey: ["billing"], queryFn: api.billing });
  const [copied, setCopied] = useState(false);
  const card = billing.data?.card;
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      hapticResult("success");
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* Baʼzi webviewʼlarda clipboard yopiq: raqam ekranda turibdi */
    }
  };
  return (
    <Card data-testid="child-pay-how">
      <CardHead title="Qanday toʻlash" />
      {card ? (
        <>
          <p className="text-ds-sm text-ds-ink2">Ustoz kartasiga oʻtkazing:</p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="whitespace-nowrap font-ds-serif text-[22px] font-semibold">{formatCard(card.number)}</p>
            <Button variant="sec" size="sm" onClick={() => void copy(card.number)}>
              {copied ? "Nusxalandi" : "Nusxalash"}
            </Button>
          </div>
          <p className="font-[550]">{card.holder}</p>
          {card.note && <p className="mt-1 text-ds-sm text-ds-ink2">{card.note}</p>}
          <p className="mt-2 text-ds-sm text-ds-ink2">Toʻlagach, chek rasmini ustozga yuboring: ustoz toʻlovni belgilaydi.</p>
        </>
      ) : (
        <p className="text-ds-sm text-ds-ink2">Toʻlov usulini ustozdan soʻrang: naqd yoki kartaga.</p>
      )}
      <Button full variant="sec" className="mt-3" onClick={() => navigate(P.chat)}>
        Ustozga yozish
      </Button>
    </Card>
  );
}

function History({ rows }: { rows: NonNullable<ChildDetail["payments"]["offline"]>["history"] }) {
  return (
    <Card flush data-testid="child-pay-history">
      <CardHead title="Toʻlovlar" className="!mb-0 px-4 pb-1 pt-4" />
      <List>
        {rows.map((h) => (
          <Row key={h.period} title={h.period} sub={`${dayMonth(h.paidOn)} kuni toʻlangan`} value={`${formatSum(h.amountUzs)} soʻm`} />
        ))}
      </List>
    </Card>
  );
}

/** Toʻlov: holat bitta gapda, qanday toʻlash va toʻlovlar tarixi */
export function ChildPaymentPage() {
  return (
    <ChildSubPage title="Toʻlov" testId="child-payment-page">
      {(d) => {
        const line = paymentLine(d.payments);
        if (!line) return <EmptyCard>Toʻlov maʼlumoti yoʻq. Farzandingiz guruhga qoʻshilgach, oylik toʻlov holati shu yerda chiqadi.</EmptyCard>;
        const off = d.payments.offline;
        const text = [line.title, line.sub].filter(Boolean).join(". ");
        return (
          <>
            {line.overdue ? (
              <Note tone="bad">{text}.</Note>
            ) : (
              <Card>
                <p className="text-[16px] font-[650]">{line.title}</p>
                {line.sub && <p className="text-ds-sm text-ds-ink2">{line.sub}</p>}
              </Card>
            )}
            {off && off.feeUzs !== 0 && <HowToPay />}
            {off && off.history.length > 0 && <History rows={off.history} />}
          </>
        );
      }}
    </ChildSubPage>
  );
}
