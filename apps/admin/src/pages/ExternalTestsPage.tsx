import { LoadFailed } from "../components/LoadFailed";
import { R } from "../lib/routes";
import { MILLIY_LEVELS, type ExternalTestDetail, formatScore, placeLabel, sinovProgress } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Download, FileSpreadsheet, FileText, Link2, PenLine, Trash2, Trophy, Upload } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Badge, Chips, ConfirmButton, Empty, Modal, NoMatch, PageHeader, SearchBox, Segmented, Spinner } from "../components/ui";
import { LogoLoader } from "@onatili/ui/loader";
import { matches } from "../lib/search";
import { api, errMsg } from "../lib/api";
import { fmtDate } from "../lib/format";
import { useToast } from "../lib/toast";
import { EssayModal } from "./ExternalEssayModal";
import { KeyButton, KeyNote, MergeButton } from "./ExternalKey";
import { ImportModal } from "./ExternalImport";
import { RaschCard, ResultCardModal, questionsLabel } from "./ExternalMilliy";
import { StudentFind } from "./ExternalFind";
import { RegradeButton } from "./ExternalPublish";
import { CardImageButton, ResultsShareModal } from "./ExternalShare";
import { LinkNames } from "./sinov/LinkNames";
import { PublishCard } from "./sinov/PublishCard";
import { SinovSteps } from "./sinov/SinovSteps";
import { WrittenCard } from "./sinov/WrittenCard";

const tone = (p: number) => (p >= 80 ? "green" : p >= 60 ? "blue" : p >= 40 ? "amber" : "red");

/** Testlar (qogʻoz sinovlar): import, tahlil, reyting */
export function ExternalTestsPage() {
  const [tab, setTab] = useState<"tests" | "ranking">("tests");
  const [importing, setImporting] = useState(false);
  const [find, setFind] = useState("");
  const q = useQuery({ queryKey: ["external"], queryFn: api.externalTests });
  const tests = (q.data?.tests ?? []).filter((t) => matches(find, t.title, t.code, t.subject, t.takenAt ? fmtDate(t.takenAt) : null));
  const navigate = useNavigate();
  return (
    <>
      <PageHeader
        title="Testlar"
        subtitle="Qogʻozda oʻtkazilgan sinov natijalarini CSV (matrix.csv) orqali import qiling: tahlil va reyting chiqadi. Oʻquvchi va ota-ona natijani siz yuborganingizdan keyin koʻradi."
        actions={
          <button className="btn-primary" onClick={() => setImporting(true)}>
            <Upload size={16} /> Import qilish
          </button>
        }
      />
      <Segmented
        className="mb-4"
        value={tab}
        onChange={setTab}
        options={
          [
            ["tests", "Testlar"],
            ["ranking", "Reyting"],
          ] as const
        }
      />
      {tab === "ranking" ? (
        <Ranking />
      ) : (
        <>
          {q.isPending && <Spinner className="text-ink-4" />}
          {q.data?.tests.length === 0 && (
            <Empty
              Icon={FileSpreadsheet}
              title="Hali import qilinmagan"
              hint="«Import qilish» tugmasini bosing: skaner eksporti yoki matrix.csv fayli bilan."
            />
          )}
          {!!q.data?.tests.length && <SearchBox className="mb-3" value={find} onChange={setFind} placeholder="Test nomi, sanasi yoki oʻquvchi ismi" />}
          <div className="space-y-2">
            {tests.map((t) => (
              <button
                key={t.id}
                onClick={() => navigate(`/external/${t.id}`)}
                className="card flex w-full items-center gap-3 p-4 text-left transition hover:border-brand"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{t.title}</p>
                  <p className="truncate text-xs text-ink-3">
                    kod {t.code} · {t.questionCount} savol · {t.takenAt ? fmtDate(t.takenAt) : ""} · {t.matched}/{t.participants} oʻquvchi topilgan
                  </p>
                  {!t.publishedAt && <p className="text-xs font-semibold text-amber-700">Yuborilmagan: oʻquvchilar hali koʻrmaydi</p>}
                </div>
                {t.avgPercent != null && <Badge tone={tone(t.avgPercent)}>oʻrtacha {formatScore(t.avgPercent)}%</Badge>}
                <ChevronRight size={16} className="text-ink-4" />
              </button>
            ))}
          </div>
          {!!q.data?.tests.length && <StudentFind q={find} noTests={!tests.length} onClear={() => setFind("")} />}
        </>
      )}
      {importing && <ImportModal onClose={() => setImporting(false)} onDone={(id) => navigate(`/external/${id}`)} />}
    </>
  );
}

function Ranking() {
  const [days, setDays] = useState<"30" | "90" | "365" | "0">("90");
  const [find, setFind] = useState("");
  const q = useQuery({ queryKey: ["external-ranking", days], queryFn: () => api.externalRanking(Number(days)) });
  // O'rin raqami butun reytingdagi o'rni bo'lib qoladi (qidiruvda ham)
  const ranked = (q.data ?? []).map((r, i) => ({ r, i })).filter(({ r }) => matches(find, r.name, r.groupName));
  return (
    <>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Chips
          value={days}
          onChange={setDays}
          options={
            [
              ["30", "30 kun"],
              ["90", "90 kun"],
              ["365", "1 yil"],
              ["0", "Hammasi"],
            ] as const
          }
        />
        <SearchBox value={find} onChange={setFind} placeholder="Oʻquvchi yoki guruh" />
      </div>
      {q.isPending && <Spinner className="text-ink-4" />}
      {q.data?.length === 0 && <Empty title="Reyting uchun natija yoʻq" />}
      {!!q.data?.length && !ranked.length && <NoMatch q={find} onClear={() => setFind("")} />}
      {ranked.length > 0 && (
        <div className="card divide-y divide-line">
          {ranked.map(({ r, i }) => (
            <Link key={r.studentId} to={`/students/${r.studentId}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
              <span className={`w-7 text-center font-bold ${i < 3 ? "text-amber-700" : "text-ink-3"}`}>
                {i < 3 ? <Trophy size={16} className="mx-auto" /> : i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{r.name}</p>
                <p className="text-xs text-ink-3">
                  {r.groupName ? `${r.groupName} · ` : ""}
                  {r.tests} ta test · eng yaxshisi {formatScore(r.best)}% · oxirgisi {formatScore(r.last)}%
                </p>
              </div>
              <Badge tone={tone(r.avgPercent)}>{formatScore(r.avgPercent)}%</Badge>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

// ===================== Bitta test: tahlil =====================

export function ExternalTestPage() {
  const { id = "" } = useParams();
  const toast = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ["external", id], queryFn: () => api.externalTest(id) });
  const refresh = () => (qc.invalidateQueries({ queryKey: ["external"] }), qc.invalidateQueries({ queryKey: ["external", id] }));
  const remove = useMutation({
    mutationFn: () => api.externalDelete(id),
    onSuccess: () => (toast("Oʻchirilganlarga oʻtdi: natijalar va esse baholari bilan 30 kun saqlanadi, ega tiklay oladi"), refresh(), navigate("/external")),
    onError: (e) => toast(errMsg(e), "error"),
  });
  const [essayOpen, setEssayOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [names, setNames] = useState(false);
  if (q.isPending) return <LogoLoader small className="py-24" />;
  if (q.isError) return <LoadFailed text={errMsg(q.error)} to={R.tests} label="Testlar roʻyxatiga qaytish" />;
  const t = q.data;
  const waiting = t.rows.filter((r) => r.student && !r.notifiedAt).length;
  const progress = sinovProgress(t);
  const essays = t.rows.filter((r) => r.essayScore != null).length;
  // Milliy sertifikat bahosi bor (skaner eksporti): daraja taqsimoti foizdan muhimroq
  const scaled = t.rows.map((r) => r.scaledScore).filter((x): x is number => x != null);
  const milliy = scaled.length > 0;
  const levels = [...MILLIY_LEVELS.map((l) => l.code), null].map((code) => ({
    label: code ?? "Sertifikatsiz",
    value: t.rows.filter((r) => r.grade === code).length,
  }));
  return (
    <div className="space-y-4">
      <Link to="/external" className="tap inline-flex items-center gap-1 text-sm font-semibold text-ink-3 hover:text-ink">
        ← Testlar
      </Link>
      <PageHeader
        title={t.title}
        subtitle={`CSV fayldan · ${t.questionCount} savol${t.subject ? ` · ${t.subject}` : ""}${t.takenAt ? ` · ${fmtDate(t.takenAt)}` : ""}`}
        actions={
          <>
            {t.rasch && (
              <button className="btn-secondary" onClick={() => setEssayOpen(true)}>
                <PenLine size={15} /> Esse ballari{essays ? ` (${essays}/${t.participants})` : ""}
              </button>
            )}
            <button className="btn-secondary" disabled={!t.participants} onClick={() => setShareOpen(true)}>
              <Download size={15} /> Yuklab olish
            </button>
            {t.rasch && <RegradeButton t={t} onDone={refresh} />}
            {t.rasch && <KeyButton t={t} onDone={refresh} />}
            {t.rasch && <MergeButton t={t} onDone={refresh} />}
            <ConfirmButton label="Oʻchirilganlarga oʻtkazilsinmi? 30 kun ichida tiklash mumkin" onConfirm={() => remove.mutate()}>
              <Trash2 size={14} />
            </ConfirmButton>
          </>
        }
      />
      <SinovSteps p={progress} />
      {names ? (
        <LinkNames t={t} onChanged={refresh} onClose={() => setNames(false)} />
      ) : (
        <>
          {progress.unlinked > 0 && (
            <div className="card flex flex-wrap items-center gap-3 border-amber-500/25 bg-amber-50 p-4 text-sm text-amber-900">
              <p className="min-w-0 flex-1">
                <b>{progress.unlinked} ta ism platformadan topilmadi.</b> Birma-bir bogʻlang: ular natijani koʻrishi va xabar olishi uchun.
              </p>
              <button className="btn-primary btn-sm" onClick={() => setNames(true)}>
                Ismlarni bogʻlash
              </button>
            </div>
          )}
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
            <aside className="order-first space-y-4 lg:order-last lg:sticky lg:top-4">
              <PublishCard t={t} p={progress} onDone={refresh} onLink={() => setNames(true)} />
              <WrittenCard t={t} p={progress} />
            </aside>
            <div className="min-w-0 space-y-4">
              <Analysis t={t} milliy={milliy} levels={levels} scaled={scaled} waiting={waiting} onChanged={refresh} />
            </div>
          </div>
        </>
      )}
      {essayOpen && <EssayModal t={t} onClose={() => setEssayOpen(false)} onDone={refresh} />}
      {shareOpen && <ResultsShareModal t={t} onClose={() => setShareOpen(false)} />}
    </div>
  );
}

type Level = { label: string; value: number };

function Analysis({
  t,
  milliy,
  levels,
  scaled,
  waiting,
  onChanged,
}: {
  t: ExternalTestDetail;
  milliy: boolean;
  levels: Level[];
  scaled: number[];
  waiting: number;
  onChanged: () => void;
}) {
  return (
    <>
      <KeyNote t={t} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Qatnashchi" value={t.participants} hint={`${t.matched} tasi platformada topilgan`} />
        <Tile
          label="Oʻrtacha"
          value={t.avgPercent != null ? `${formatScore(t.avgPercent)}%` : "—"}
          hint={t.stats.median != null ? `mediana ${formatScore(t.stats.median)}%` : undefined}
        />
        {milliy ? (
          <Tile
            label="Oʻrtacha ball"
            value={formatScore(Math.round((scaled.reduce((s, x) => s + x, 0) / scaled.length) * 10) / 10)}
            hint={`75 dan · sertifikat olgan: ${t.rows.filter((r) => r.grade).length} ta`}
          />
        ) : (
          <Tile label="Eng yuqori" value={t.rows[0] ? `${formatScore(t.rows[0].percent)}%` : "—"} hint={t.rows[0]?.name} />
        )}
        <Tile
          label="Xabar"
          value={t.notifiedAt ? fmtDate(t.notifiedAt) : t.publishedAt ? "ochiq" : "yuborilmagan"}
          hint={waiting ? `${waiting} ta oʻquvchi kutmoqda` : undefined}
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-4 sm:p-5">
          {milliy ? (
            <>
              <h2 className="mb-1 font-bold">Darajalar</h2>
              <p className="mb-3 text-xs text-ink-3">Milliy sertifikat shkalasi (Rasch), faqat test qismi: esse bu faylda yoʻq</p>
              <Bars items={levels} />
            </>
          ) : (
            <>
              <h2 className="mb-3 font-bold">Foiz taqsimoti</h2>
              <Bars items={t.stats.buckets.map((b) => ({ label: b.label, value: b.count }))} />
            </>
          )}
        </section>
        {t.stats.sections.length > 0 ? (
          <section className="card p-4 sm:p-5">
            <h2 className="mb-3 font-bold">Boʻlimlar boʻyicha oʻrtacha</h2>
            <ul className="space-y-2 text-sm">
              {t.stats.sections.map((s, i) => (
                <li key={i}>
                  <div className="mb-1 flex justify-between gap-3">
                    <span className="text-ink-2">
                      {s.title ?? `${i + 1}-boʻlim`}
                      {s.title !== questionsLabel(s) && <span className="text-ink-4"> ({questionsLabel(s)})</span>}
                    </span>
                    <b>{formatScore(s.avgPercent)}%</b>
                  </div>
                  <div className="h-1.5 rounded-full bg-surface-3">
                    <div className={`h-full rounded-full ${s.avgPercent < 50 ? "bg-amber-400" : "bg-brand"}`} style={{ width: `${s.avgPercent}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <Hardest t={t} />
        )}
      </div>
      {t.stats.sections.length > 0 && <Hardest t={t} />}
      <section className="card p-4 sm:p-5">
        <h2 className="mb-1 font-bold">Har savol: toʻgʻri javob ulushi</h2>
        <p className="mb-3 text-xs text-ink-3">Qizil: yarmidan kami toʻgʻri yechgan. Shu savollar mavzusini darsda qayta koʻring</p>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(52px,1fr))] gap-1.5">
          {t.stats.questions.map((x) => (
            <div
              key={x.q}
              title={`${x.q}-savol: ${x.correctPct}% toʻgʻri, ${x.blankPct}% boʻsh`}
              className={`rounded-md px-1 py-1.5 text-center text-xs ${x.correctPct < 50 ? "bg-red-100 text-red-700" : x.correctPct < 75 ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}
            >
              <p className="text-[10px] text-ink-4">{x.q}</p>
              <b>{Math.round(x.correctPct)}%</b>
            </div>
          ))}
        </div>
      </section>
      <RaschCard t={t} />
      <Results t={t} onChanged={onChanged} />
    </>
  );
}

function Hardest({ t }: { t: ExternalTestDetail }) {
  const hard = [...t.stats.questions].sort((a, b) => a.correctPct - b.correctPct).slice(0, 8);
  return (
    <section className="card p-4 sm:p-5">
      <h2 className="mb-3 font-bold">Eng koʻp xato qilingan savollar</h2>
      <Bars items={hard.map((x) => ({ label: `${x.q}-savol`, value: x.correctPct, suffix: "% toʻgʻri" }))} max={100} warn />
    </section>
  );
}

function Results({ t, onChanged }: { t: ExternalTestDetail; onChanged: () => void }) {
  const [linking, setLinking] = useState<ExternalTestDetail["rows"][number] | null>(null);
  const [showUnmatched, setShowUnmatched] = useState(false);
  const [card, setCard] = useState<ExternalTestDetail["rows"][number] | null>(null);
  const [find, setFind] = useState("");
  const unlinked = t.participants - t.matched;
  const rows = (showUnmatched ? t.rows.filter((r) => !r.student) : t.rows).filter((r) => matches(find, r.name, r.username, r.student?.name, r.grade));
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 px-4 pt-4 sm:px-5">
        <h2 className="flex-1 font-bold">Natijalar</h2>
        {unlinked > 0 && (
          <button
            className={`btn-sm btn ${showUnmatched ? "border border-amber-500/25 bg-amber-100 text-amber-800" : "btn-secondary"}`}
            onClick={() => setShowUnmatched(!showUnmatched)}
          >
            Topilmaganlar ({unlinked})
          </button>
        )}
        <SearchBox className="sm:w-64" value={find} onChange={setFind} placeholder="Ism yoki @username" />
      </div>
      {find.trim() && !rows.length && (
        <div className="p-4">
          <NoMatch q={find} onClear={() => setFind("")} />
        </div>
      )}
      <ul className="mt-3 divide-y divide-line border-t border-line">
        {rows.map((r) => (
          <ResultRow key={r.id} t={t} r={r} onCard={() => setCard(r)} onLink={() => setLinking(r)} />
        ))}
      </ul>
      {card && <ResultCardModal t={t} row={card} onClose={() => setCard(null)} />}
      {linking && <LinkModal testId={t.id} row={linking} onClose={() => setLinking(null)} onDone={onChanged} />}
    </section>
  );
}

type ResultRowData = ExternalTestDetail["rows"][number];

/** Natija ballari bir qatorda: esse yo'q bo'lsa test bali umumiy ball bilan bir xil, takrorlanmaydi */
function scoreLine(r: ResultRowData) {
  const essay = r.essayScore != null;
  const test = r.testScore != null && (essay || r.scaledScore == null) ? ` · test ${formatScore(r.testScore)}` : "";
  return `${r.correct} toʻgʻri · ${r.wrong} xato · ${r.blank} boʻsh${test}${essay ? ` · esse ${formatScore(r.essayScore ?? 0)}/24` : ""}${
    r.scaledScore != null ? ` · ${formatScore(r.scaledScore)} ball` : ""
  }${r.grade ? ` · ${r.grade}` : ""}`;
}

/** Telefonda: ism va foiz bir qatorda, ballar ostida to'liq kenglikda, amallar pastda (sig'masa keyingi qatorga o'tadi) */
function ResultRow({ t, r, onCard, onLink }: { t: ExternalTestDetail; r: ResultRowData; onCard: () => void; onLink: () => void }) {
  const badge = <Badge tone={tone(r.percent)}>{formatScore(r.percent)}%</Badge>;
  const btn = "btn-ghost btn-sm gap-1.5 px-2.5 sm:h-9 sm:w-9 sm:p-0";
  return (
    <li className="flex flex-wrap items-start gap-x-2 gap-y-1.5 px-4 py-3 sm:flex-nowrap sm:items-center sm:gap-3 sm:px-5">
      <span className="w-6 shrink-0 text-center font-bold leading-6 text-ink-3 sm:w-7">{r.rank}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 break-words font-semibold sm:truncate">
            {r.student ? (
              <Link to={`/students/${r.student.id}`} className="hover:underline">
                {r.student.name}
              </Link>
            ) : (
              r.name
            )}
            {r.student && r.student.name !== r.name && <span className="ml-1.5 text-xs font-normal text-ink-4">testda: {r.name}</span>}
          </p>
          <span className="shrink-0 sm:hidden">{badge}</span>
        </div>
        <p className="mt-0.5 break-words text-xs text-ink-3 sm:truncate">
          {scoreLine(r)}
          {!r.student && r.outsider && <span className="text-ink-4"> · roʻyxatda yoʻq (begona)</span>}
          {!r.student && !r.outsider && <span className="text-amber-700"> · platformada topilmadi</span>}
        </p>
      </div>
      <div className="order-last flex w-full flex-wrap gap-1 pl-6 sm:order-none sm:w-auto sm:flex-nowrap sm:pl-0">
        {t.rasch && (
          <button className={btn} onClick={onCard} title="Natija kartasi" aria-label="Natija kartasi">
            <FileText size={15} />
            <span className="sm:hidden">Karta</span>
          </button>
        )}
        <CardImageButton t={t} row={r} className={btn} />
        <button className={btn} onClick={onLink} title="Oʻquvchiga bogʻlash yoki uzish" aria-label="Oʻquvchiga bogʻlash yoki uzish">
          <Link2 size={15} />
          <span className="sm:hidden">Bogʻlash</span>
        </button>
      </div>
      <span className="hidden shrink-0 sm:inline-flex">{badge}</span>
    </li>
  );
}

function LinkModal({ testId, row, onClose, onDone }: { testId: string; row: ExternalTestDetail["rows"][number]; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [q, setQ] = useState(row.name);
  const roster = useQuery({ queryKey: ["roster", "", ""], queryFn: () => api.roster("", "") });
  const save = useMutation({
    mutationFn: (v: { studentId: string | null; outsider?: boolean }) => api.externalLink(testId, row.id, v.studentId, v.outsider),
    onSuccess: (_, v) => (toast(v.outsider ? "Roʻyxatda yoʻq deb belgilandi" : v.studentId ? "Bogʻlandi" : "Bogʻlanish uzildi"), onDone(), onClose()),
    onError: (e) => toast(errMsg(e), "error"),
  });
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = (roster.data ?? []).filter((s) => words.every((w) => `${s.name} ${s.username ?? ""}`.toLowerCase().includes(w))).slice(0, 30);
  return (
    <Modal title={`«${row.name}» kim?`} onClose={onClose}>
      <input className="input mb-3" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ism yoki @username" />
      {roster.isPending && <Spinner className="text-ink-4" />}
      <ul className="divide-y divide-line">
        {list.map((s) => (
          <li key={s.studentId}>
            <button
              className="flex w-full items-center gap-3 px-2 py-2.5 text-left hover:bg-surface-2"
              disabled={save.isPending}
              onClick={() => save.mutate({ studentId: s.studentId })}
            >
              <span className="min-w-0 flex-1 truncate font-semibold">{s.name}</span>
              <span className="text-xs text-ink-3">{placeLabel(s)}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        {!row.student && !row.outsider && (
          <button className="btn-secondary btn-sm" onClick={() => save.mutate({ studentId: null, outsider: true })}>
            Roʻyxatda yoʻq (begona)
          </button>
        )}
        {(row.student || row.outsider) && (
          <button className="btn-secondary btn-sm" onClick={() => save.mutate({ studentId: null })}>
            Bogʻlanishni uzish
          </button>
        )}
      </div>
    </Modal>
  );
}

function Tile({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  // So'z bilan yozilgan qiymat («yuborilmagan») telefonda ikki ustunli kartaga sig'sin, bo'linib ketmasin
  const wordy = typeof value === "string" && /[a-z]{6,}/i.test(value);
  return (
    <div className="card p-4">
      <p className="text-[13px] font-semibold text-ink-3">{label}</p>
      <p className={`mt-1 break-words font-bold leading-tight tracking-tight sm:truncate ${wordy ? "text-sm sm:text-2xl" : "text-xl sm:text-2xl"}`}>{value}</p>
      {hint && <p className="mt-0.5 line-clamp-2 text-xs text-ink-3 sm:truncate">{hint}</p>}
    </div>
  );
}

function Bars({ items, max, warn }: { items: { label: string; value: number; suffix?: string }[]; max?: number; warn?: boolean }) {
  const top = max ?? Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-1.5">
      {items.map((b) => (
        <li key={b.label} className="flex items-center gap-3 text-sm">
          <span className="w-16 shrink-0 text-ink-2">{b.label}</span>
          <div className="h-4 flex-1 overflow-hidden rounded bg-surface-3">
            <div className={`h-full rounded ${warn && b.value < 50 ? "bg-red-400/70" : "bg-brand/80"}`} style={{ width: `${(b.value / top) * 100}%` }} />
          </div>
          <b className="w-20 text-right text-xs">
            {formatScore(b.value)}
            {b.suffix ?? ""}
          </b>
        </li>
      ))}
    </ul>
  );
}
