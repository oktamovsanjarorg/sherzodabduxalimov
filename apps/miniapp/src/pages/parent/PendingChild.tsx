import { Button, Card, CardHead } from "@onatili/ui";
import { Clock } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { P } from "../../lib/routes";

/**
 * Ustoz tasdigʻi kutilmoqda (maket ilova-14, uchinchi holat): nima boʻlishi, qachon va tasdiqdan keyin nima koʻrinishi.
 * `name`: farzandning toʻliq ismi.
 */
export function PendingChild({ name }: { name: string }) {
  const navigate = useNavigate();
  return (
    <>
      <Card data-testid="child-pending">
        <div className="flex items-start gap-3">
          <span className="grid size-10 flex-none place-items-center rounded-full bg-ds-soft text-ds-brand-ink">
            <Clock size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[16px] font-[650]">Ustoz sizga qoʻngʻiroq qiladi</p>
            <p className="mt-0.5 text-ds-sm text-ds-ink2">{name}ning ota-onasi ekaningizni tasdiqlash uchun. Odatda 1 kun ichida.</p>
          </div>
        </div>
      </Card>
      <Card>
        <CardHead title="Tasdiqlangach nimani koʻrasiz" />
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-ds-sm">
          <li>Har darsdan keyin: keldimi, bahosi, ustoz izohi</li>
          <li>Esse va sinov natijalari</li>
          <li>Toʻlov holati</li>
        </ul>
      </Card>
      <Button full variant="sec" onClick={() => navigate(P.chat)}>
        Ustozga yozish
      </Button>
    </>
  );
}
