import { formatMoney } from "@onatili/shared";
import { Button, Card } from "@onatili/ui";
import { useNavigate } from "react-router-dom";
import { R } from "../../lib/routes";
import { haptic } from "../../lib/telegram";

/** Bir martalik bepul AI tekshiruv ishlatilgan: ustozga pullik yuborish (yoqilgan bo'lsa) yoki to'liq ochish qadamlari */
export function TrialUsed({ teacherPrice = null }: { teacherPrice?: number | null }) {
  const navigate = useNavigate();
  const toTeacher = () => {
    haptic();
    navigate(R.essayNew, { state: { mode: "TEACHER" } });
  };
  const toSteps = () => {
    haptic();
    navigate(R.today);
  };
  return (
    <Card className="flex flex-col gap-3" data-testid="essay-trial-used">
      <h2 className="text-ds-h2 font-[650]">Bepul essengizni ishlatdingiz</h2>
      <p className="text-ds-sm text-ds-ink2">
        {teacherPrice ? "Esseni ustozga pullik tekshirtirishingiz mumkin. Yana bepul AI tekshiruvi" : "Yana esse yuborish"} uchun ota-onangiz ulanishi, ustoz
        tasdigʻi va toʻlov kerak.
      </p>
      {teacherPrice && (
        <Button full onClick={toTeacher}>
          Ustozga yuborish, {formatMoney(teacherPrice)}
        </Button>
      )}
      <Button full variant={teacherPrice ? "sec" : undefined} onClick={toSteps}>
        Qadamlarni koʻrish
      </Button>
    </Card>
  );
}
