import type { GradingQueue, GradingSource } from "@onatili/shared";
import { Button, Chips, Hero, Note, Page, PageHead, Segment } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { errMsg } from "../../lib/api";
import { gradingApi, claimKey } from "../../lib/grading-api";
import { R } from "../../lib/routes";
import { EssayEntryModal } from "../EssayEntryModal";
import { EssayLog, EssayStats } from "../EssayInsights";
import { PANEL_PAGE } from "../more/MorePage";
import { PaceStats } from "./PaceStats";
import { QueueList } from "./QueueList";
import { Sources } from "./Sources";

type View = "queue" | "all" | "stats";
type Filter = "ALL" | "TEST" | "GROUP_ESSAY" | "SENT" | "MOCK";

/** Eski `?tab=` manzillar: Esselar sahifasining boʻlimlari yangi joylarga (soʻrov qatori saqlanadi) */
function legacyTarget(params: URLSearchParams): string | null {
  const tab = params.get("tab");
  const test = params.get("test");
  const batch = params.get("batch");
  if (tab === "offline") return `${R.gradingTests}${test ? `?test=${test}` : ""}`;
  if (tab === "group") return `${R.gradingGroups}${batch ? `?batch=${batch}` : ""}`;
  return null;
}

const count = (q: GradingQueue | undefined, kind: GradingSource["kind"]) => q?.sources.filter((s) => s.kind === kind).reduce((n, s) => n + s.waiting, 0) ?? 0;

/** Baholash: bitta navbat (R-10). Sinov yozma ishi, guruh essesi, ustozga yuborilgan va ilovadagi esselar bir ro'yxatda */
export function GradingPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [entry, setEntry] = useState(false);
  const [filter, setFilter] = useState<Filter>("ALL");
  const tab = params.get("tab");
  const view: View = tab === "log" ? "all" : tab === "stats" ? "stats" : "queue";
  const queue = useQuery({ queryKey: ["grading-queue"], queryFn: gradingApi.queue, refetchInterval: 30_000 });
  const items = useQuery({ queryKey: ["grading-items"], queryFn: gradingApi.items, refetchInterval: 30_000 });
  const pace = useQuery({ queryKey: ["grading-pace"], queryFn: gradingApi.pace, refetchInterval: 60_000 });
  const keys = useMemo(() => (items.data ?? []).map((i) => claimKey(i.kind, i.id)), [items.data]);
  const holders = useQuery({
    queryKey: ["grading-holders", keys.join()],
    queryFn: () => gradingApi.holders(keys),
    enabled: keys.length > 0,
    refetchInterval: 20_000,
  });
  const legacy = legacyTarget(params);
  if (legacy) return <Navigate replace to={legacy} />;

  const q = queue.data;
  const shown = (items.data ?? []).filter((i) => filter === "ALL" || i.group === filter);
  const next = q?.next;
  const chips = [
    { value: "ALL" as const, label: "Hammasi", count: q?.waiting ?? 0 },
    { value: "TEST" as const, label: "Sinov", count: count(q, "TEST") },
    { value: "GROUP_ESSAY" as const, label: "Guruh essesi", count: count(q, "GROUP_ESSAY") },
    { value: "SENT" as const, label: "Ustozga yuborilgan", count: count(q, "SENT") },
    { value: "MOCK" as const, label: "Ilovadan", count: count(q, "MOCK") },
  ];
  return (
    <Page className={PANEL_PAGE}>
      <PageHead
        title="Baholash"
        sub={pace.data ? `Bugun baholandi: ${pace.data.gradedToday} ta` : undefined}
        right={
          <Button size="sm" variant="sec" onClick={() => setEntry(true)}>
            <Plus size={16} aria-hidden="true" /> Esse kiritish
          </Button>
        }
      />
      {entry && <EssayEntryModal onClose={() => setEntry(false)} onDone={() => (setEntry(false), setParams({ tab: "log" }))} />}
      <Segment
        label="Boʻlim"
        className="md:max-w-md"
        options={[
          { value: "queue", label: "Navbat" },
          { value: "all", label: "Barcha esselar" },
          { value: "stats", label: "Statistika" },
        ]}
        value={view}
        onChange={(v) => setParams(v === "queue" ? {} : { tab: v === "all" ? "log" : "stats" })}
      />
      {view === "all" && (
        <div className="rounded-ds-card bg-ds-paper p-3 md:p-4">
          <EssayLog />
        </div>
      )}
      {view === "stats" && (
        <>
          <PaceStats pace={pace.data} />
          <div className="rounded-ds-card bg-ds-paper p-3 md:p-4">
            <EssayStats />
          </div>
        </>
      )}
      {view === "queue" && (
        <>
          {queue.isError && <Note tone="bad">{errMsg(queue.error)}</Note>}
          <div className="grid gap-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:gap-4">
            <Hero>
              <p className="text-ds-sm text-white/80">{next || !q ? "Baholanmagan" : "Navbat boʻsh"}</p>
              <p className="font-ds-serif text-[26px] font-semibold leading-tight">{q?.waiting ?? "…"} ta esse</p>
              <Button disabled={!next} onClick={() => next && navigate(R.grade(next.kind === "TEST" ? "test" : "essay", next.id))}>
                Navbatdan boshlash
              </Button>
            </Hero>
            <Sources sources={q?.sources ?? []} />
          </div>
          <Chips label="Manba" options={chips} value={filter} onChange={setFilter} />
          {!items.isPending && !shown.length ? (
            <Note tone="ok">{filter === "ALL" ? "Baholanadigan esse yoʻq." : "Bu manbada baholanadigan esse yoʻq."}</Note>
          ) : (
            <QueueList items={shown} holders={holders.data ?? {}} loading={items.isPending} />
          )}
        </>
      )}
    </Page>
  );
}
