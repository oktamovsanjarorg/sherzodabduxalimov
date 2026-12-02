import { OFFLINE_ESSAY_MAX_PAGES, OFFLINE_ESSAY_STATUS_LABELS, formatScore, type OfflineEssayRow } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, ChevronRight, ClipboardList, Sparkles } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Badge, Empty, NoMatch, SearchBox, Spinner } from "../components/ui";
import { errMsg } from "../lib/api";
import { fmtDate } from "../lib/format";
import { offlineApi } from "../lib/offline-essay-api";
import { matches } from "../lib/search";
import { useToast } from "../lib/toast";
import { OfflineAgreement } from "./OfflineAgreement";
import { OfflineEssayReview } from "./OfflineEssayReview";
import { EssaySettings } from "./OfflineEssaySettings";

const TONE = { NONE: "gray", DRAFT: "blue", CHECKING: "amber", CHECKED: "brand", FAILED: "red" } as const;

/** Esselar → Offline esse: qog'ozda o'tkazilgan testning yozma ishlari. AI taxminiy baho beradi, ballni ustoz tasdiqlaydi */
export function OfflineEssays() {
  const tests = useQuery({ queryKey: ["offline-essay-tests"], queryFn: offlineApi.tests });
  // Offline test sahifasidagi «Varoqlar va baholash» shu testni ochadi
  const [params] = useSearchParams();
  const [picked, setPicked] = useState<string | null>(params.get("test"));
  if (tests.isPending) return <Spinner className="text-ink-4" />;
  if (tests.isError) return <p className="text-sm text-red-600">{errMsg(tests.error)}</p>;
  if (!tests.data.length)
    return (
      <Empty
        Icon={ClipboardList}
        title="Milliy sertifikat shaklidagi offline test yo'q"
        hint="Avval «Baholash → Offline testlar»da test natijalarini yuklang."
      />
    );
  const id = picked && tests.data.some((t) => t.id === picked) ? picked : tests.data[0].id;
  return (
    <div className="space-y-4">
      <OfflineAgreement />
      <div>
        <label className="label" htmlFor="offline-test">
          Test
        </label>
        <select id="offline-test" className="input" value={id} onChange={(e) => setPicked(e.target.value)}>
          {tests.data.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
              {t.takenAt ? ` · ${fmtDate(t.takenAt)}` : ""} — {t.confirmed}/{t.total} baholangan
            </option>
          ))}
        </select>
      </div>
      <TestEssays key={id} testId={id} />
    </div>
  );
}

function TestEssays({ testId }: { testId: string }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(null);
  const [find, setFind] = useState("");
  const t = useQuery({
    queryKey: ["offline-essays", testId],
    queryFn: () => offlineApi.test(testId),
    // AI ishlayotgan yoki varoq yuklangach o'zi boshlashi kutilayotgan bo'lsa holat o'zi yangilanib tursin
    refetchInterval: (q) => {
      const d = q.state.data;
      const auto = d?.essayAi && d.essayPrompt && d.aiEnabled;
      return d?.rows.some((r) => r.status === "CHECKING" || (auto && r.status === "DRAFT" && r.pages > 0)) ? 5000 : false;
    },
  });
  const refresh = () => (
    qc.removeQueries({ queryKey: ["offline-essay-page"] }),
    qc.invalidateQueries({ queryKey: ["offline-essays", testId] }),
    qc.invalidateQueries({ queryKey: ["offline-essay-tests"] })
  );
  const check = useMutation({
    mutationFn: () => offlineApi.check(testId),
    onSuccess: (r) => (toast(r.queued ? `${r.queued} ta esse AI'ga yuborildi` : "Yuboriladigan yangi esse yo'q"), refresh()),
    onError: (e) => toast(errMsg(e), "error"),
  });
  if (t.isPending) return <Spinner className="text-ink-4" />;
  if (t.isError) return <p className="text-sm text-red-600">{errMsg(t.error)}</p>;
  const d = t.data;
  const ready = d.rows.filter((r) => r.pages > 0 && (r.status === "DRAFT" || r.status === "FAILED")).length;
  const count = (f: (r: OfflineEssayRow) => boolean) => d.rows.filter(f).length;
  const rows = d.rows.filter((r) => matches(find, r.name, r.student?.name));
  return (
    <>
      <EssaySettings key={`${d.essayPrompt}-${d.essayAi}`} d={d} onSaved={refresh} />
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <p className="min-w-0 flex-1 text-sm text-ink-2">
          {d.rows.length} o'quvchi · varoqli {count((r) => r.pages > 0)}
          {d.essayAi && ` · AI baholagan ${count((r) => r.status === "CHECKED")}`} · tasdiqlangan {count((r) => r.essayScore != null)}
        </p>
        {d.essayAi && (
          <button
            className="btn-primary w-full sm:w-auto"
            disabled={!ready || !d.essayPrompt || !d.aiEnabled || check.isPending}
            onClick={() => check.mutate()}
            title={!d.aiEnabled ? "AI tekshiruvi serverda o'chirilgan" : !d.essayPrompt ? "Avval mavzuni yozing" : undefined}
          >
            <Sparkles size={16} /> AI'ga yuborish{ready ? ` (${ready})` : ""}
          </button>
        )}
      </div>
      <p className="text-xs text-ink-3">
        Har o'quvchining varag'ini suratga oling (ko'pi bilan {OFFLINE_ESSAY_MAX_PAGES} ta).{" "}
        {d.essayAi
          ? "AI bir daqiqadan keyin o'zi taxminiy baho beradi; xato bergani bo'lsa «AI'ga yuborish»ni bosing. Ball faqat siz tasdiqlaganingizda natijaga yoziladi."
          : "AI baholashi o'chirilgan: esseni ochib, o'zingiz baholang."}
      </p>
      <SearchBox value={find} onChange={setFind} placeholder="O'quvchi ismi" />
      {!rows.length && find.trim() && <NoMatch q={find} onClear={() => setFind("")} />}
      <div className="card divide-y divide-line overflow-hidden empty:hidden">
        {rows.map((r) => (
          <Row key={r.resultId} r={r} onOpen={() => setOpen(r.resultId)} onChanged={refresh} />
        ))}
      </div>
      {open && <OfflineEssayReview resultId={open} onClose={() => setOpen(null)} onChanged={refresh} />}
    </>
  );
}

function Row({ r, onOpen, onChanged }: { r: OfflineEssayRow; onOpen: () => void; onChanged: () => void }) {
  const toast = useToast();
  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      for (const f of files.slice(0, OFFLINE_ESSAY_MAX_PAGES - r.pages)) await offlineApi.addPage(r.resultId, f);
    },
    onSuccess: onChanged,
    onError: (e) => (toast(errMsg(e), "error"), onChanged()),
  });
  const full = r.pages >= OFFLINE_ESSAY_MAX_PAGES || r.status === "CHECKING";
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
      <button className="flex min-w-0 flex-1 basis-48 items-center gap-2 text-left" onClick={onOpen} disabled={r.status === "NONE"}>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">{r.student?.name ?? r.name}</span>
          <span className="block text-xs text-ink-3">
            {r.pages ? `${r.pages} varoq` : "varoq yo'q"}
            {r.aiTotal != null && ` · AI: ${formatScore(r.aiTotal)}/24 (taxminiy)`}
            {r.error && ` · ${r.error}`}
          </span>
        </span>
        {r.status !== "NONE" && <ChevronRight size={16} className="shrink-0 text-ink-4" />}
      </button>
      {r.essayScore != null ? (
        <Badge tone="green">{formatScore(r.essayScore)}/24</Badge>
      ) : (
        <Badge tone={TONE[r.status]}>{OFFLINE_ESSAY_STATUS_LABELS[r.status]}</Badge>
      )}
      <label className={`btn-secondary btn-sm ${full || upload.isPending ? "pointer-events-none opacity-50" : "cursor-pointer"}`}>
        {upload.isPending ? <Spinner /> : <Camera size={14} />} Varoq
        <input
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          disabled={full || upload.isPending}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (files.length) upload.mutate(files);
          }}
        />
      </label>
    </div>
  );
}
