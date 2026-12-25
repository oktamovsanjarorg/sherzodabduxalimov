import type { GradingPace } from "@onatili/shared";
import { Card, Stat } from "@onatili/ui";

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

/** «Statistika» boshida: bugun kim nechta baholadi va bitta ishga oʻrtacha qancha vaqt ketadi (oʻlchov yetmasa chiqmaydi) */
export function PaceStats({ pace }: { pace: GradingPace | undefined }) {
  if (!pace) return null;
  return (
    <Card className="grid grid-cols-2 gap-3 md:max-w-md">
      <Stat
        label="Bugun baholandi"
        value={pace.gradedToday}
        note={pace.byStaff
          .slice(0, 3)
          .map((s) => `${s.name.split(" ")[0]} ${s.count}`)
          .join(", ")}
      />
      {pace.avgSeconds ? <Stat label="Bitta ishga" value={mmss(pace.avgSeconds)} note="oʻrtacha, daqiqa" /> : null}
    </Card>
  );
}
