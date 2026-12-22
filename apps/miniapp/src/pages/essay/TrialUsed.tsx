import { Button, Card } from "@onatili/ui";
import { useNavigate } from "react-router-dom";
import { R } from "../../lib/routes";
import { haptic } from "../../lib/telegram";

/** Bir martalik bepul esse ishlatilgan: mavzu va varaqni bekorga kiritmasin, keyingi qadam shu yerda aytiladi */
export function TrialUsed() {
  const navigate = useNavigate();
  return (
    <Card className="flex flex-col gap-3" data-testid="essay-trial-used">
      <h2 className="text-ds-h2 font-[650]">Bepul essengizni ishlatdingiz</h2>
      <p className="text-ds-sm text-ds-ink2">Yana esse yuborish uchun ota-onangiz ulanishi, ustoz tasdigʻi va toʻlov kerak.</p>
      <Button
        full
        onClick={() => {
          haptic();
          navigate(R.today);
        }}
      >
        Qadamlarni koʻrish
      </Button>
    </Card>
  );
}
