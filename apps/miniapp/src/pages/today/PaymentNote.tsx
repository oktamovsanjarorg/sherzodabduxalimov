import { paymentText, type PaymentNoticeInput } from "@onatili/shared";
import { Button, Note } from "@onatili/ui";
import { useNavigate } from "react-router-dom";
import { haptic } from "../../lib/telegram";

/**
 * Toʻlov eslatmasi: qancha, qachongacha va karta raqami. Faqat muddatga 3 kun qolsa yoki oʻtgan boʻlsa; kechikkani qizil.
 * Oʻquvchi («Bugun») va ota-ona («Farzandim») ilovasida bitta: `to` — toʻlov sahifasi
 */
export function PaymentNote({ payment, to, testId }: { payment: PaymentNoticeInput; to: string; testId: string }) {
  const navigate = useNavigate();
  const text = paymentText(payment);
  if (!text) return null;
  return (
    <Note tone={payment.level === "overdue" ? "bad" : "warn"} className="!p-4" data-testid={testId} data-level={payment.level}>
      <p className="text-ds-h2 font-[650]">{text.title}</p>
      <p className="mt-0.5 text-ds-sm text-ds-ink2">{text.sub}</p>
      <Button
        full
        className="mt-3 !bg-ds-deep"
        onClick={() => {
          haptic();
          navigate(to);
        }}
      >
        Karta raqamini koʻrish
      </Button>
    </Note>
  );
}
