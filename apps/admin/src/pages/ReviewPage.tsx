import { Chips, EmptyState, ErrorState, PageHead, Skeleton, cx } from "@onatili/ui";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FOCUS, MoreButton } from "../components/PanelUi";
import { BulkBar, Filters } from "../components/review/Bulk";
import { Duplicates } from "../components/review/Duplicates";
import { NewcomerCard } from "../components/review/NewcomerCard";
import { errMsg } from "../lib/api";
import { useChunks } from "../lib/chunks";
import { R } from "../lib/routes";
import { can } from "../lib/session";
import { filterNewcomers, NO_FILTER, REVIEW_VIEW, type ReviewTab, useDuplicates, useNewcomers, useParentRequests } from "../lib/students";
import { LinkCard } from "../components/parents/LinkCard";

type NewcomerTab = keyof typeof REVIEW_VIEW;
const isNewcomerTab = (t: ReviewTab): t is NewcomerTab => t in REVIEW_VIEW;

const EMPTY: Record<Exclude<ReviewTab, "dups">, [title: string, text: string]> = {
  new: ["Hammasi koʻrib chiqilgan", "Botga yangi oʻquvchi kirsa, shu yerda chiqadi."],
  parents: ["Yangi soʻrov yoʻq", "Ota-ona botda raqamini ulashsa, soʻrovi shu yerda chiqadi."],
  old: ["Eski soʻrov yoʻq", "30 kundan beri javobsiz turganlar shu yerga oʻtadi."],
  archive: ["Arxiv boʻsh", "Arxivga olinganlar oʻchmaydi, istagan payt qaytarasiz."],
};

/** Koʻrib chiqish: botga oʻzi kirgan oʻquvchilar va ota-ona soʻrovlari */
export function ReviewPage() {
  const [params, setParams] = useSearchParams();
  const parentsAllowed = can("PARENTS");
  const news = useNewcomers();
  const requests = useParentRequests();
  const dups = useDuplicates();
  const counts = {
    new: news.data?.counts.active ?? 0,
    parents: requests.data?.length ?? 0,
    old: news.data?.counts.old ?? 0,
    archive: news.data?.counts.archive ?? 0,
    dups: dups.data?.length ?? 0,
  };
  const tabs = (
    [
      ["new", "Yangi"],
      ["parents", "Ota-onalar"],
      ["old", "Eski"],
      ["archive", "Arxiv"],
      ["dups", "Ikki marta"],
    ] as const
  ).filter(([t]) => (t === "parents" ? parentsAllowed : t !== "dups" || counts.dups > 0));
  const tab: ReviewTab = tabs.find(([t]) => t === params.get("tab"))?.[0] ?? "new";
  const [picking, setPicking] = useState(false);
  const setTab = (t: ReviewTab) => {
    setPicking(false);
    setParams(t === "new" ? {} : { tab: t }, { replace: true });
  };
  const canPick = isNewcomerTab(tab) && counts[tab] > 0;
  const sub = [`${counts.new} yangi oʻquvchi`, parentsAllowed && `${counts.parents} ota-ona soʻrovi`].filter(Boolean).join(", ");
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-3 font-ds text-ds-base text-ds-ink [font-variant-numeric:tabular-nums]">
      <Link to={R.students} className={cx("inline-flex min-h-ds-tap items-center gap-2 self-start px-1 text-[14px] font-semibold text-ds-brand-ink", FOCUS)}>
        <ArrowLeft size={18} aria-hidden="true" /> Oʻquvchilar
      </Link>
      <PageHead
        title="Koʻrib chiqish"
        sub={news.data ? sub : " "}
        right={
          canPick && (
            <button
              type="button"
              aria-pressed={picking}
              onClick={() => setPicking(!picking)}
              className={cx("min-h-ds-tap flex-none px-1 text-[14px] font-semibold text-ds-brand-ink", FOCUS)}
            >
              {picking ? "Tayyor" : "Tanlash"}
            </button>
          )
        }
      />
      <Chips
        label="Boʻlim"
        className="flex-wrap !gap-1.5 max-[389px]:[&>button]:px-[11px]"
        value={tab}
        onChange={setTab}
        options={tabs.map(([value, label]) => ({ value, label, count: counts[value] }))}
      />
      {tab === "parents" && <Requests />}
      {tab === "dups" && <Duplicates />}
      {isNewcomerTab(tab) && <Newcomers key={tab} tab={tab} picking={picking && canPick} />}
    </div>
  );
}

function Loading() {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <Skeleton className="h-32" />
      <Skeleton className="h-32" />
    </div>
  );
}

function Newcomers({ tab, picking }: { tab: NewcomerTab; picking: boolean }) {
  const q = useNewcomers(REVIEW_VIEW[tab]);
  const [filter, setFilter] = useState(NO_FILTER);
  const [picked, setPicked] = useState<string[]>([]);
  // Filtr koʻrinmay turganda ishlamaydi: roʻyxat sababsiz qisqarib qolmasin
  const filters = tab === "old" || picking;
  const all = q.data?.rows ?? [];
  const rows = filters ? filterNewcomers(all, filter) : all;
  const { shown, left, more } = useChunks(rows, 40, JSON.stringify(filter));
  const ids = rows.map((r) => r.studentId);
  const chosen = ids.filter((id) => picked.includes(id));
  if (q.isError && !q.data) return <ErrorState text={errMsg(q.error)} onRetry={() => void q.refetch()} />;
  if (q.isPending) return <Loading />;
  return (
    <>
      {filters && all.length > 0 && <Filters value={filter} onChange={setFilter} />}
      {shown.map((s) => (
        <NewcomerCard
          key={s.studentId}
          s={s}
          selected={picking ? picked.includes(s.studentId) : undefined}
          onSelect={(on) => setPicked(on ? [...picked, s.studentId] : picked.filter((x) => x !== s.studentId))}
        />
      ))}
      <MoreButton left={left} onClick={more} />
      {!all.length && <EmptyState title={EMPTY[tab][0]} text={EMPTY[tab][1]} />}
      {all.length > 0 && !rows.length && <EmptyState title="Topilmadi" text="Bu filtrga mos oʻquvchi yoʻq." />}
      {picking && rows.length > 0 && <BulkBar all={ids} chosen={chosen} archive={tab === "archive"} onPick={setPicked} />}
    </>
  );
}

function Requests() {
  const q = useParentRequests();
  if (q.isError && !q.data) return <ErrorState text={errMsg(q.error)} onRetry={() => void q.refetch()} />;
  if (q.isPending) return <Loading />;
  return (
    <>
      {q.data.length ? (
        <p className="px-1 text-ds-sm text-ds-ink2">Raqamga qoʻngʻiroq qilib, haqiqatan ota-onasi ekanini tekshiring.</p>
      ) : (
        <EmptyState title={EMPTY.parents[0]} text={EMPTY.parents[1]} />
      )}
      {q.data.map((l) => (
        <LinkCard key={l.id} link={l} />
      ))}
      <Link to={R.parents} className={cx("min-h-ds-tap self-start px-1 py-3 text-[14px] font-semibold text-ds-brand-ink", FOCUS)}>
        Tasdiqlangan va rad etilganlar
      </Link>
    </>
  );
}
