import type { ChildDetail } from "@onatili/shared";
import { Card, List, Note, Row } from "@onatili/ui";
import { Wallet } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { AppLink } from "../../components/AppLink";
import { P } from "../../lib/routes";
import { paymentLine } from "./childText";

/**
 * Toʻlov: joyida boʻlsa pastda bitta qator («4-yanvargacha toʻlangan»); kechikkan boʻlsa tepada qizil eslatma.
 * `place` qaysi joy chizilayotganini aytadi: bir vaqtda faqat bittasi chiqadi.
 */
export function PaymentCard({ child, place }: { child: ChildDetail; place: "top" | "bottom" }) {
  const navigate = useNavigate();
  const line = paymentLine(child.payments);
  if (!line || line.overdue !== (place === "top")) return null;
  if (line.overdue)
    return (
      <Note tone="bad" data-testid="child-payment" data-overdue="true">
        <b>{line.title}.</b> {line.sub ? `${line.sub}. ` : ""}
        <span className="[&>a]:text-inherit [&>a]:underline">
          <AppLink to={P.payment}>Qanday toʻlash</AppLink>
        </span>
      </Note>
    );
  return (
    <Card flush data-testid="child-payment" data-overdue="false">
      <List>
        <Row icon={<Wallet size={22} aria-hidden="true" />} title={line.title} sub={line.sub} chevron onClick={() => navigate(P.payment)} />
      </List>
    </Card>
  );
}
