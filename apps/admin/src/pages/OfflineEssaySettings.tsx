import { R } from "../lib/routes";
import { aiCostLabel, type OfflineEssayTestDetail } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, PenLine, Sparkles } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Spinner, Toggle } from "../components/ui";
import { errMsg } from "../lib/api";
import { offlineApi } from "../lib/offline-essay-api";
import { useToast } from "../lib/toast";

/** Offline test essesi sozlamasi: mavzu (vaziyat matni) va «AI ham baholasin» */
export function EssaySettings({ d, onSaved }: { d: OfflineEssayTestDetail; onSaved: () => void }) {
  const toast = useToast();
  const [edit, setEdit] = useState(!d.essayPrompt);
  const [text, setText] = useState(d.essayPrompt ?? "");
  const [ai, setAi] = useState(d.essayAi);
  const prompt = text.trim();
  // Hali AI ko'rmagan va ustoz baholamagan ishlar: narx shularga hisoblanadi
  const unchecked = d.rows.filter((r) => r.status !== "CHECKED" && r.essayScore == null).length;
  const save = useMutation({
    mutationFn: () => offlineApi.setSettings(d.id, { prompt: prompt || null, ai }),
    onSuccess: () => (toast("Saqlandi"), setEdit(false), onSaved()),
    onError: (e) => toast(errMsg(e), "error"),
  });
  if (!edit)
    return (
      <div className="card flex items-start gap-3 p-4">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="label mb-1">Esse mavzusi</p>
          <p className="line-clamp-3 whitespace-pre-line text-sm">{d.essayPrompt ?? <span className="text-ink-3">Yozilmagan</span>}</p>
          <p className="flex items-center gap-1.5 text-xs text-ink-3">
            <Sparkles size={13} className={d.essayAi ? "text-brand" : ""} />
            {!d.essayAi
              ? "AI baholamaydi: esselarni faqat siz baholaysiz"
              : d.essayPrompt
                ? "AI ham baholaydi, lekin faqat siz «AIʼga yuborish»ni bosganingizda. Yakuniy ballni siz qoʻyasiz"
                : "AI baholashi uchun mavzuni yozing"}
          </p>
          {d.essayAi && (
            <p className="text-xs text-ink-3">
              Taxminan {aiCostLabel(unchecked)} soʻm ({unchecked} ta ish)
            </p>
          )}
        </div>
        <button className="btn-ghost btn-sm" onClick={() => setEdit(true)}>
          Oʻzgartirish
        </button>
      </div>
    );
  const short = prompt.length > 0 && prompt.length < 10;
  return (
    <div className="card space-y-3 p-4">
      <div className="space-y-2">
        <label className="label" htmlFor={`essay-prompt-${d.id}`}>
          Esse mavzusi (vaziyat matni)
        </label>
        <textarea id={`essay-prompt-${d.id}`} className="input min-h-[110px] py-2" value={text} onChange={(e) => setText(e.target.value)} />
        <p className={`text-xs ${short ? "text-amber-700" : "text-ink-3"}`}>
          {short ? "Mavzuni toʻliq yozing." : "Imtihonda berilgan mavzu yoki vaziyat matnini aynan yozing: AI esse shu mavzuga mosligini tekshiradi."}
        </p>
      </div>
      <Toggle
        checked={ai}
        onChange={setAi}
        label="AI ham baholasin"
        hint={
          d.aiEnabled
            ? "Varoqlarni yuklab «AIʼga yuborish»ni bosganingizda AI taxminiy baho beradi. Natijaga faqat siz qoʻygan ball yoziladi."
            : "AI tekshiruvi serverda hozircha oʻchirilgan: yoqsangiz ham AI baholamaydi."
        }
      />
      <div className="flex gap-2">
        <button className="btn-primary btn-sm" disabled={short || (ai && !prompt) || save.isPending} onClick={() => save.mutate()}>
          {save.isPending && <Spinner />} Saqlash
        </button>
        {d.essayPrompt && (
          <button className="btn-ghost btn-sm" onClick={() => (setText(d.essayPrompt ?? ""), setAi(d.essayAi), setEdit(false))}>
            Bekor qilish
          </button>
        )}
      </div>
      {ai && !prompt && <p className="text-xs text-amber-700">AI baholashi uchun mavzu kerak.</p>}
      {ai && (
        <p className="text-xs text-ink-3" data-testid="ai-cost">
          Shu sinov uchun taxminan {aiCostLabel(unchecked)} soʻm ({unchecked} ta ish). AI bali oʻquvchiga hech qachon koʻrinmaydi: yakuniy ballni siz qoʻyasiz.
        </p>
      )}
    </div>
  );
}

/** Offline test sahifasidagi «Esse» bo'limi: mavzu, AI tanlovi va baholash holati */
export function TestEssayCard({ testId, bare }: { testId: string; bare?: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["offline-essays", testId], queryFn: () => offlineApi.test(testId) });
  if (!q.data) return null;
  const d = q.data;
  const count = (f: (r: OfflineEssayTestDetail["rows"][number]) => boolean) => d.rows.filter(f).length;
  const refresh = () => (qc.invalidateQueries({ queryKey: ["offline-essays", testId] }), qc.invalidateQueries({ queryKey: ["offline-essay-tests"] }));
  return (
    <section className="space-y-3">
      {!bare && (
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="flex flex-1 items-center gap-2 font-bold">
            <PenLine size={16} /> Esse
          </h2>
          <Link to={`${R.gradingTests}?test=${testId}`} className="btn-secondary btn-sm">
            Varoqlar va baholash <ChevronRight size={14} />
          </Link>
        </div>
      )}
      <p className="text-sm text-ink-2">
        {d.rows.length} oʻquvchi · varoqli {count((r) => r.pages > 0)}
        {d.essayAi && ` · AI baholagan ${count((r) => r.status === "CHECKED")}`} · siz baholagan {count((r) => r.essayScore != null)}
      </p>
      <EssaySettings key={`${d.essayPrompt}-${d.essayAi}`} d={d} onSaved={refresh} />
    </section>
  );
}
