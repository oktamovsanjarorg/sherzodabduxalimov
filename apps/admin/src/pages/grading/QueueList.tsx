import { formatScore, type GradingItem } from "@onatili/shared";
import { Chevron, cx, Lock, Skeleton, Tag } from "@onatili/ui";
import { Link } from "react-router-dom";
import { claimKey } from "../../lib/grading-api";
import { R } from "../../lib/routes";

const GROUP_LABEL: Record<GradingItem["group"], string> = { TEST: "Sinov", GROUP_ESSAY: "Guruh", SENT: "Ustozga yuborilgan", MOCK: "Ilovadan" };

/** Telefondagi ikkinchi qator: mavzuning oʻzi; sinov, guruh va ilovadagi ishda manba nomi va turi */
const ABOUT: Record<GradingItem["group"], (where: string) => string> = {
  TEST: (w) => `${w}, yozma ish`,
  GROUP_ESSAY: (w) => `${w}, guruh essesi`,
  SENT: (w) => w,
  MOCK: (w) => `${w}, ilovadan`,
};

/** «3 kun kutmoqda»: eng eski ish qancha kutganini bilish uchun */
function waited(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (min < 60) return "hozirgina tushdi";
  return min < 1440 ? `${Math.round(min / 60)} soat kutmoqda` : `${Math.round(min / 1440)} kun kutmoqda`;
}

const COLS = "lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_90px_130px_150px]";

function Head() {
  return (
    <div
      role="row"
      className={cx("hidden gap-3 border-b border-ds-line px-4 py-2.5 text-ds-xs font-semibold uppercase tracking-wide text-ds-ink2 lg:grid", COLS)}
    >
      <span>Oʻquvchi</span>
      <span>Qayerdan</span>
      <span>Varaq</span>
      <span>AI taklifi</span>
      <span>Kim oldi</span>
    </div>
  );
}

function AiCell({ it }: { it: GradingItem }) {
  if (it.aiFailed) return <Tag tone="warn">AI oʻqiy olmadi</Tag>;
  if (it.ai === null) return null;
  return <Tag tone="ai">{formatScore(it.ai)}/24</Tag>;
}

/** Navbat qatorlari: telefonda ikki qator, kompyuterda jadval («Kim oldi» ustuni bilan) */
export function QueueList({ items, holders, loading }: { items: GradingItem[] | undefined; holders: Record<string, string>; loading: boolean }) {
  if (loading) return <Skeleton className="h-40 w-full rounded-ds-card" />;
  return (
    <div role="table" aria-label="Baholash navbati" className="overflow-hidden rounded-ds-card bg-ds-paper">
      <Head />
      <ul className="flex flex-col">
        {items?.map((it) => {
          const by = holders[claimKey(it.kind, it.id)];
          return (
            <li key={`${it.kind}:${it.id}`} role="row" className="border-b border-ds-line last:border-b-0">
              <Link
                to={R.grade(it.kind, it.id)}
                className={cx("grid min-h-ds-row items-center gap-x-3 gap-y-0.5 px-4 py-2.5", COLS, "grid-cols-[minmax(0,1fr)_auto]")}
              >
                <span className="min-w-0">
                  <span className="block truncate font-[550]">{it.name}</span>
                  <span className="block truncate text-ds-sm text-ds-ink2 lg:hidden">{ABOUT[it.group](it.where)}</span>
                </span>
                <span className="hidden min-w-0 lg:block">
                  <span className="block truncate text-ds-sm">{it.where}</span>
                  <span className="block text-ds-xs text-ds-ink2">
                    {GROUP_LABEL[it.group]} · {waited(it.since)}
                  </span>
                </span>
                <span className="hidden text-ds-sm lg:block">{it.pages ? `${it.pages} bet` : "matn"}</span>
                <span className="flex items-center justify-end gap-2 lg:justify-start">
                  <AiCell it={it} />
                  <span className="lg:hidden">
                    <Chevron />
                  </span>
                </span>
                <span className="hidden lg:block">{by && <Lock who={by} />}</span>
              </Link>
              {by && (
                <p className="px-4 pb-2 text-ds-xs text-ds-ink2 lg:hidden">
                  <Lock who={by} />
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
