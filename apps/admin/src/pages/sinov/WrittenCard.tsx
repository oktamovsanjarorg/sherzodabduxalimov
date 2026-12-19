import type { ExternalTestDetail, SinovProgress } from "@onatili/shared";
import { Progress } from "@onatili/ui";
import { Link } from "react-router-dom";
import { R } from "../../lib/routes";
import { TestEssayCard } from "../OfflineEssaySettings";

/** 3-qadam: yozma ish. Qancha baholangani, navbatni ochish va AI taklifi (sinov bo'yicha, standart o'chiq) */
export function WrittenCard({ t, p }: { t: ExternalTestDetail; p: SinovProgress }) {
  if (!t.rasch) return null;
  const total = t.rows.filter((r) => !r.outsider).length;
  const graded = total - p.ungraded;
  return (
    <section id="sinov-yozma" className="space-y-3 rounded-ds-card bg-ds-paper p-4" aria-label="Yozma ish">
      <div className="flex items-baseline gap-2">
        <h2 className="flex-1 text-[17px] font-[650]">Yozma ish</h2>
        <span className="text-ds-sm font-semibold" data-testid="written-count">
          {graded} <span className="font-normal text-ds-ink2">/ {total}</span>
        </span>
      </div>
      <Progress value={total ? graded / total : 0} label="Baholangan yozma ishlar" />
      <Link
        to={`${R.gradingTests}?test=${t.id}`}
        className="flex min-h-ds-btn w-full items-center justify-center rounded-ds-ctl bg-ds-soft px-[18px] font-semibold text-ds-brand-ink"
      >
        {p.ungraded ? "Navbatni ochish" : "Varoqlarni koʻrish"}
      </Link>
      <p className="text-ds-sm text-ds-ink2">Kulrang ball — AI taklifi, ustoz hali tasdiqlamagan. Oʻquvchiga hech qachon koʻrinmaydi.</p>
      <TestEssayCard testId={t.id} bare />
    </section>
  );
}
