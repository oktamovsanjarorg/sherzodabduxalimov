import type { ChildDetail } from "@onatili/shared";
import { Card, List, Row } from "@onatili/ui";
import { Wallet } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { P } from "../../lib/routes";
import { PaymentNote } from "../today/PaymentNote";
import { owedPayment, paymentLine } from "./childText";

/**
 * Toʻlov: joyida boʻlsa pastda bitta qator («4-yanvargacha toʻlangan»); muddati tugagan boʻlsa eng tepada qancha va qachon,
 * karta raqamiga tugma. `place` qaysi joy chizilayotganini aytadi: bir vaqtda faqat bittasi chiqadi.
 */
export function PaymentCard({ child, place }: { child: ChildDetail; place: "top" | "bottom" }) {
  const navigate = useNavigate();
  const owed = owedPayment(child.payments);
  if (place === "top") return owed && <PaymentNote payment={owed} to={P.payment} testId="child-payment" />;
  const line = owed ? null : paymentLine(child.payments);
  if (!line) return null;
  return (
    <Card flush data-testid="child-payment" data-level="none">
      <List>
        <Row icon={<Wallet size={22} aria-hidden="true" />} title={line.title} sub={line.sub} chevron onClick={() => navigate(P.payment)} />
      </List>
    </Card>
  );
}
