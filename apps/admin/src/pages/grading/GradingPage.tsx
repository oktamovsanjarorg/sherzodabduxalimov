import type { GradingQueue, GradingSource } from "@onatili/shared";
import { Button, Card, CardHead, Chips, Hero, Note, Page, PageHead, Segment, Stat } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { errMsg } from "../../lib/api";
import { fmtShortDateTime } from "../../lib/format";
import { gradingApi, claimKey } from "../../lib/grading-api";
import { R } from "../../lib/routes";
import { EssayEntryModal } from "../EssayEntryModal";
import { EssayLog, EssayStats } from "../EssayInsights";
import { PANEL_PAGE } from "../more/MorePage";
import { QueueList, waited } from "./QueueList";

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
const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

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
        sub={q ? (q.waiting ? `${q.waiting} ta esse kutmoqda${q.oldestAt ? `. Eng eskisi: ${waited(q.oldestAt)}` : ""}` : "Hamma esse baholangan") : undefined}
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
        <div className="rounded-ds-card bg-ds-paper p-3 md:p-4">
          <EssayStats />
        </div>
      )}
      {view === "queue" && (
        <>
          {queue.isError && <Note tone="bad">{errMsg(queue.error)}</Note>}
          <div className="grid gap-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:gap-4">
            <Hero>
              <p className="text-ds-sm text-white/80">{next ? "Navbat tayyor" : "Navbat boʻsh"}</p>
              <p className="font-ds-serif text-[26px] font-semibold leading-tight">{q?.waiting ?? "…"} ta esse</p>
              <Button disabled={!next} onClick={() => next && navigate(R.grade(next.kind === "TEST" ? "test" : "essay", next.id))}>
                Navbatdan boshlash
              </Button>
            </Hero>
            <Card className="grid grid-cols-3 gap-3">
              <Stat
                label="Bugun baholandi"
                value={pace.data?.gradedToday ?? "—"}
                note={pace.data?.byStaff
                  .slice(0, 3)
                  .map((s) => `${s.name.split(" ")[0]} ${s.count}`)
                  .join(", ")}
              />
              <Stat
                label="Bitta ishga"
                value={pace.data?.avgSeconds ? mmss(pace.data.avgSeconds) : "—"}
                note={pace.data?.avgSeconds ? "oʻrtacha, daqiqa" : "oʻlchash uchun ish yetmaydi"}
              />
              <Stat label="Jami esse" value={q?.totalEssays ?? "—"} note="barchasi" />
            </Card>
          </div>
          <Chips label="Manba" options={chips} value={filter} onChange={setFilter} />
          {!items.isPending && !shown.length ? (
            <Note tone="ok">{filter === "ALL" ? "Baholanadigan esse yoʻq." : "Bu manbada baholanadigan esse yoʻq."}</Note>
          ) : (
            <QueueList items={shown} holders={holders.data ?? {}} loading={items.isPending} />
          )}
          <Sources sources={q?.sources ?? []} />
        </>
      )}
    </Page>
  );
}

/** Manbalar: varoq yuklash, AIʼga yuborish va eʼlon qilish shu yerdan (qogʻoz sinov, guruh essesi) */
function Sources({ sources }: { sources: GradingSource[] }) {
  const tests = sources.filter((s) => s.kind === "TEST");
  const groups = sources.filter((s) => s.kind === "GROUP_ESSAY");
  return (
    <Card>
      <CardHead
        title="Varoq yuklash va eʼlon"
        right={
          <Link to={R.gradingGroups} className="text-ds-sm font-semibold text-ds-brand-ink">
            Guruh essesi
          </Link>
        }
      />
      <ul className="mt-1 flex flex-col gap-1 text-[15px]">
        {tests.map((s) =>
          s.kind === "TEST" ? (
            <li key={s.id}>
              <Link to={`${R.gradingTests}?test=${s.id}`} className="flex min-h-[44px] items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-[550]">{s.title}</span>
                <span className="text-ds-sm text-ds-ink2">
                  {s.waiting} kutmoqda{s.noPages ? `, ${s.noPages} varaqsiz` : ""}
                  {s.date ? ` · ${fmtShortDateTime(s.date)}` : ""}
                </span>
              </Link>
            </li>
          ) : null,
        )}
        {groups.map((s) =>
          s.kind === "GROUP_ESSAY" ? (
            <li key={s.id}>
              <Link to={`${R.gradingGroups}?batch=${s.id}`} className="flex min-h-[44px] items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-[550]">
                  {s.groupName}: {s.title}
                </span>
                <span className="text-ds-sm text-ds-ink2">
                  {s.waiting} kutmoqda{s.noPages ? `, ${s.noPages} varaqsiz` : ""}
                </span>
              </Link>
            </li>
          ) : null,
        )}
        {!tests.length && !groups.length && <li className="text-ds-sm text-ds-ink2">Hozir varoq yuklanadigan sinov yoki guruh essesi yoʻq.</li>}
      </ul>
    </Card>
  );
}
