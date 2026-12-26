import type { TeacherStats } from "@onatili/shared";
import { Card, CardHead } from "@onatili/ui";
import { Columns, SERIES } from "./charts";

const ddmm = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;

/** Shu oyda oxirgi 8 hafta, boshqa davrda davr haftalari: oʻquvchilar ilovada nima qilgan. Hech narsa boʻlmasa chizilmaydi */
export function WeeksCard({ weeks, last8 }: { weeks: TeacherStats["weeks"]; last8: boolean }) {
  if (!weeks.some((w) => w.lessons + w.tests + w.essays > 0)) return null;
  return (
    <Card>
      <CardHead title="Haftalik faollik" right={<span className="text-ds-sm text-ds-ink2">{last8 ? "Oxirgi 8 hafta" : "Tanlangan davr"}</span>} />
      <Columns
        series={[
          { name: "Koʻrilgan darslar", color: SERIES[0] },
          { name: "Ishlangan testlar", color: SERIES[1] },
          { name: "Esselar", color: SERIES[2] },
        ]}
        data={weeks.map((w) => ({
          key: w.start,
          label: ddmm(w.start),
          title: `${ddmm(w.start)} dan boshlangan hafta`,
          values: [w.lessons, w.tests, w.essays],
        }))}
        format={String}
      />
    </Card>
  );
}
