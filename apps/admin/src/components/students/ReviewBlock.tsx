import { Card, cx } from "@onatili/ui";
import { ChevronRight, UserPlus, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { R } from "../../lib/routes";
import { useDuplicates, useNewcomers, useParentRequests } from "../../lib/students";
import { FOCUS } from "../PanelUi";

/** Koʻrib chiqiladigan ishlar soni. `later`: eski soʻrovlar va arxivdagilar (shoshilinch emas) */
export function useReviewCounts() {
  const news = useNewcomers();
  const parents = useParentRequests();
  const dups = useDuplicates();
  return {
    fresh: news.data?.total ?? 0,
    parents: parents.data?.length ?? 0,
    dups: dups.data?.length ?? 0,
    later: (news.data?.counts.old ?? 0) + (news.data?.counts.archive ?? 0),
  };
}
export type ReviewCounts = ReturnType<typeof useReviewCounts>;
export const nothingToReview = (c: ReviewCounts) => !c.fresh && !c.parents && !c.dups;

/** «Koʻrib chiqish kerak»: har katak oʻz roʻyxatini ochadi, 0 boʻlsa katak ham, blok ham chiqmaydi */
export function ReviewBlock({ counts }: { counts: ReviewCounts }) {
  if (nothingToReview(counts)) return null;
  const { fresh, parents, dups } = counts;
  return (
    <Card className="flex flex-col gap-2.5">
      <h2 className="text-ds-h2 font-[650]">Koʻrib chiqish kerak</h2>
      {fresh + parents > 0 && (
        <div className="flex gap-2.5">
          {fresh > 0 && <Cell to={R.review} Icon={UserPlus} n={fresh} label="yangi" tone="bg-ds-soft text-ds-brand-ink" />}
          {parents > 0 && <Cell to={R.reviewTab("parents")} Icon={Users} n={parents} label="ota-ona" tone="bg-ds-gold-soft text-ds-gold" />}
        </div>
      )}
      {dups > 0 && (
        <Link to={R.reviewTab("dups")} className={cx("-mb-2 flex min-h-ds-tap items-center gap-1 text-[14px] font-semibold text-ds-brand-ink", FOCUS)}>
          <span className="min-w-0">{dups} oʻquvchi ikki marta kiritilgan</span>
          <ChevronRight size={16} aria-hidden="true" className="flex-none" />
        </Link>
      )}
    </Card>
  );
}

function Cell({ to, Icon, n, label, tone }: { to: string; Icon: typeof Users; n: number; label: string; tone: string }) {
  return (
    <Link to={to} className={cx("flex min-h-[48px] min-w-0 flex-1 items-center gap-2 rounded-ds-ctl px-3 max-[359px]:px-2.5", tone, FOCUS)}>
      <Icon size={20} aria-hidden="true" className="flex-none" />
      <span className="min-w-0 flex-1 whitespace-nowrap text-ds-ink">
        <b className="font-[650]">{n}</b> {label}
      </span>
      <ChevronRight size={18} aria-hidden="true" className="flex-none opacity-60 max-[359px]:hidden" />
    </Link>
  );
}
