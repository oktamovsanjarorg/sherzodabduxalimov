import type { ChildDetail } from "@onatili/shared";
import { AttendanceStrip, Button, Chevron, cx, Hero } from "@onatili/ui";
import { MessageCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { P } from "../../lib/routes";
import { haptic } from "../../lib/telegram";
import { absentLine, lessonDay, stripDays } from "./childText";

/**
 * «Farzandim» tepasidagi bitta gap (maket ilova-14): «Darsga keldi, baho 5» yoki «Darsga kelmadi».
 * Kelmagan kuni blok qizil va shu yerning oʻzida «Ustozga yozish»; boshqa kunlari ostida oxirgi darslar chizigʻi.
 */
export function LessonHero({ child, today }: { child: ChildDetail; today: string }) {
  const navigate = useNavigate();
  const go = (to: string) => () => {
    haptic();
    navigate(to);
  };
  const { lesson } = child;
  const records = child.attendance.records;
  const bad = lesson.tone === "bad";
  const day = lessonDay(lesson, today);
  const sub = bad ? "text-[#f3cfcb]" : "text-ds-on-deep";
  const strip = stripDays(records);
  const extra = bad ? absentLine(records, lesson.date, today) : lesson.note ? null : lesson.monthText;

  return (
    <Hero className={cx(bad && "!bg-[#7c1d17]")} data-testid="child-lesson" data-tone={lesson.tone} data-when={lesson.when}>
      {day && <p className={cx("text-ds-sm", sub)}>{day}</p>}
      <p className="font-ds-serif text-[25px] font-semibold leading-[1.2]">{lesson.text}</p>
      {lesson.note && <p className={cx("text-ds-sm", sub)}>Ustoz izohi: {lesson.note}</p>}
      {extra && <p className={cx("text-ds-sm", sub)}>{extra}</p>}
      {bad ? (
        <Button full onClick={go(P.chat)}>
          <MessageCircle size={20} aria-hidden="true" />
          Ustozga yozish
        </Button>
      ) : (
        strip.days.length > 0 && (
          <button
            type="button"
            onClick={go(P.attendance)}
            aria-label="Davomatni ochish"
            className="mt-0.5 flex min-h-ds-tap items-center justify-between gap-2 rounded-ds-chip text-left [&>svg]:text-white/60"
          >
            <AttendanceStrip days={strip.days} label={strip.label} />
            <Chevron />
          </button>
        )
      )}
    </Hero>
  );
}
