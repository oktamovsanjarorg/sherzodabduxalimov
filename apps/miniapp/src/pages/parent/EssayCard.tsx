import type { ChildDetail } from "@onatili/shared";
import { Bands, Card, CardHead, Score, TeacherNote } from "@onatili/ui";
import { AppLink } from "../../components/AppLink";
import { dayWord, ymdOfIso } from "../../lib/dates";
import { P } from "../../lib/routes";
import { aiLine, essayBands } from "./childText";

/**
 * Oxirgi yozma ish: ustoz bali, 12 band va ustoz soʻzi birinchi ekranda. Ustoz baholamagan boʻlsa,
 * AI taxmini faqat matnda aytiladi: ota-onaga u «ball» boʻlib koʻrinmaydi.
 */
export function EssayCard({ child, today }: { child: ChildDetail; today: string }) {
  const last = child.essays.find((e) => e.source === "teacher");
  const ai = child.essays.filter((e) => e.source === "ai");
  return (
    <Card data-testid="child-essay">
      <CardHead title="Yozma ish (esse)" right={child.essays.length ? <AppLink to={P.essays}>Hammasi</AppLink> : undefined} />
      {last ? (
        <>
          <div className="mb-2 flex items-center justify-between gap-2.5">
            <p className="min-w-0 text-ds-sm">{last.title}</p>
            <Score value={last.score} max={last.max} />
          </div>
          <Bands bands={essayBands(last)} />
          {last.comment && (
            <TeacherNote who="Ustoz" when={dayWord(ymdOfIso(last.date), today)} className="mt-3 [&>blockquote]:line-clamp-5">
              {last.comment}
            </TeacherNote>
          )}
        </>
      ) : (
        <p className="text-ds-sm text-ds-ink2">
          {ai.length ? `Hali ustoz baholagan esse yoʻq. ${aiLine(child.name, ai)}` : "Hali esse yoʻq. Ustoz baholagach, ball va izohi shu yerda chiqadi."}
        </p>
      )}
    </Card>
  );
}
