import type { ChildDetail, ChildHighlight } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CalendarCheck, FileSpreadsheet, Sparkles, Star, Wallet, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { api } from "../../lib/api";
import { formatDate } from "../../lib/hooks";
import { AttendanceSection, EssaysSection, PaymentsSection, TestsSection } from "./ChildSections";

type Tab = "attendance" | "tests" | "essays" | "payments";
const TABS: { key: Tab; label: string }[] = [
  { key: "attendance", label: "Davomat" },
  { key: "tests", label: "Testlar" },
  { key: "essays", label: "Esselar" },
  { key: "payments", label: "To'lov" },
];
const HL: Record<ChildHighlight["tone"], { cls: string; Icon: LucideIcon }> = {
  good: { cls: "bg-success/10 text-success", Icon: Sparkles },
  warn: { cls: "bg-amber-500/10 text-amber-600", Icon: AlertTriangle },
  bad: { cls: "bg-danger/10 text-danger", Icon: AlertTriangle },
};
const shortYmd = (d: string) => d.split("-").reverse().slice(0, 2).join(".");

interface TileData {
  tab: Tab;
  Icon: LucideIcon;
  label: string;
  value: string;
  hint: string;
  tone?: "good" | "bad";
}

/** Xulosa kartochkalari: har biri o'z bo'limini ochadi */
function tiles(d: ChildDetail): TileData[] {
  const m = d.attendance.month;
  const last = d.tests[0];
  const off = d.payments.offline;
  const sub = d.payments.subscription;
  const pay: Omit<TileData, "tab" | "Icon" | "label"> =
    off?.feeUzs === 0
      ? { value: "Bepul", hint: "to'lov yo'q", tone: "good" }
      : off?.overdueDays
        ? { value: "Kechikkan", hint: `${off.overdueDays} kun`, tone: "bad" }
        : off?.coveredUntil
          ? { value: "To'langan", hint: `${shortYmd(off.coveredUntil)} gacha`, tone: "good" }
          : sub
            ? { value: "Obuna", hint: `${formatDate(sub.endsAt)} gacha` }
            : { value: "—", hint: "ma'lumot yo'q" };
  return [
    {
      tab: "attendance",
      Icon: CalendarCheck,
      label: "Davomat · 30 kun",
      value: m.total ? `${m.came}/${m.total}` : "—",
      hint: m.total ? (m.absent ? `${m.absent} marta kelmadi` : m.late ? `${m.late} marta kechikdi` : "hammasiga keldi") : "dars belgilanmagan",
      tone: m.total ? (m.absent ? "bad" : "good") : undefined,
    },
    {
      tab: "attendance",
      Icon: Star,
      label: "Dars bahosi",
      value: m.avgGrade != null ? `${String(m.avgGrade).replace(".", ",")}` : "—",
      hint: m.avgGrade != null ? "o'rtacha, 5 dan" : "baho qo'yilmagan",
    },
    {
      tab: "tests",
      Icon: FileSpreadsheet,
      label: "Oxirgi test",
      value: last ? `${Math.round(last.percent)}%` : d.pendingTests.length ? "Kutilmoqda" : "—",
      hint: last ? `${last.rank}-o'rin / ${last.participants}` : d.pendingTests.length ? "tekshirilmoqda" : "hali yo'q",
    },
    { tab: "payments", Icon: Wallet, label: "To'lov", ...pay },
  ];
}

function Tile({ t, onClick }: { t: TileData; onClick: () => void }) {
  const color = t.tone === "bad" ? "text-danger" : t.tone === "good" ? "text-success" : "text-text";
  return (
    <button onClick={onClick} className="tap card flex flex-col items-start gap-0.5 p-3 text-left">
      <span className="flex items-center gap-1.5 text-[11px] font-semibold text-hint">
        <t.Icon size={13} /> {t.label}
      </span>
      <span className={`text-xl font-extrabold tabular-nums ${color}`}>{t.value}</span>
      <span className="text-xs text-hint">{t.hint}</span>
    </button>
  );
}

/** Bitta farzand: xulosa (muhim belgilar + 4 ko'rsatkich), keyin bo'limlar */
export function ChildPanel({ id }: { id: string }) {
  const q = useQuery({ queryKey: ["child", id], queryFn: () => api.child(id), refetchInterval: 60_000 });
  const [tab, setTab] = useState<Tab>("attendance");
  if (q.isPending) return <div className="skeleton h-64" />;
  if (q.isError) return <p className="card text-center text-sm text-hint">{q.error.message}</p>;
  const d = q.data;
  const open = (t: Tab) => {
    setTab(t);
    document.getElementById("child-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <div className="space-y-3">
      <div className="card">
        <p className="text-lg font-extrabold">{d.name}</p>
        <p className="text-sm text-hint">{[d.groupName, d.schedule].filter(Boolean).join(" · ") || "Online o'quvchi"}</p>
      </div>
      {d.highlights.length > 0 && (
        <ul className="space-y-1.5">
          {d.highlights.map((h) => {
            const s = HL[h.tone];
            return (
              <li key={h.text} className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${s.cls}`}>
                <s.Icon size={16} className="shrink-0" /> {h.text}
              </li>
            );
          })}
        </ul>
      )}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {tiles(d).map((t) => (
          <Tile key={t.label} t={t} onClick={() => open(t.tab)} />
        ))}
      </div>
      <div id="child-tabs" className="scroll-mt-20 pt-2">
        <div className="mb-3 grid grid-cols-4 gap-1 rounded-xl bg-hint/10 p-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`tap rounded-lg py-2 text-[13px] font-bold ${tab === t.key ? "bg-section text-text shadow-sm" : "text-hint"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab === "attendance" && <AttendanceSection d={d} />}
        {tab === "tests" && <TestsSection d={d} />}
        {tab === "essays" && <EssaysSection d={d} />}
        {tab === "payments" && <PaymentsSection d={d} />}
      </div>
    </div>
  );
}
