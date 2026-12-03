import { ESSAY_STATUS_LABELS, MAX_ESSAY_PAGES, type EssayReviewView, formatScore } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Camera, ImageOff, PenLine, Sparkles, Trash2, UserCheck } from "lucide-react";
import { useState } from "react";
import { Badge, ConfirmButton, Modal, Spinner } from "../components/ui";
import { api, errMsg } from "../lib/api";
import { entryApi } from "../lib/essay-entry-api";
import { fmtDateTime } from "../lib/format";
import { useToast } from "../lib/toast";
import { GoldAddButton } from "./GoldAdd";
import { ReviewModal } from "./HwEssays";

/** Ballga qarab rang: 18+ yaxshi, 12+ o'rtacha, undan pasti zaif (24 ballik mezon) */
export const scoreTone = (s: number) => (s >= 18 ? "green" : s >= 12 ? "blue" : s >= 6.5 ? "amber" : "red");

// ===================== Bitta esse: to'liq tafsilot =====================

export function EssayDetailModal({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useQuery({
    queryKey: ["essay-detail", id],
    queryFn: () => api.essayDetail(id),
    refetchInterval: (x) => (x.state.data?.status === "AI_CHECKING" ? 5000 : false),
  });
  const [grading, setGrading] = useState(false);
  const e = q.data;
  const ai = e?.reviews.find((r) => r.source === "AI");
  const teacher = e?.reviews.find((r) => r.source === "TEACHER");
  // AI baholagan esseni ustoz ham baholaydi (oxirgi so'z ustozda); ustoz esselari «Qo'lyozma» bo'limida.
  // Ustoz kiritgan esseni AI'siz ham baholash mumkin
  const entered = !!e?.enteredBy;
  const canGrade = (e?.mode === "AI" && e.status === "AI_CHECKED") || (entered && !!e?.pages && e.status !== "AI_CHECKING");
  const canAi = entered && (e?.status === "DRAFT" || e?.status === "AI_FAILED" || (e?.status === "REVIEWED" && !ai));
  // Kiritilgan esse: varoqni o'chirish/qo'shish mumkin (baholangan bo'lsa ham), AI tekshirayotgan paytdan tashqari
  const editable = entered && e?.status !== "AI_CHECKING";
  if (e && grading) return <ReviewModal essay={e} onClose={() => setGrading(false)} />;
  const footer = e && (
    <>
      {entered && e.status !== "AI_CHECKING" && <DeleteEntry id={e.id} graded={!!(ai || teacher)} onDone={onClose} />}
      {(e.pages > 0 || e.text) && <GoldAddButton essayId={e.id} />}
      {canAi && <EntryCheck id={e.id} retry={e.status === "AI_FAILED"} />}
      {canGrade && (
        <button className="btn-primary" onClick={() => setGrading(true)}>
          <PenLine size={15} /> {teacher ? "Qayta baholash" : "Baholash"}
        </button>
      )}
    </>
  );
  return (
    <Modal wide title={e ? e.student.name : "Esse"} onClose={onClose} footer={footer}>
      {q.isPending && <Spinner className="text-ink-4" />}
      {e && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
              <Badge tone={e.mode === "AI" ? "brand" : "amber"}>{e.mode === "AI" ? "AI tekshiruvi" : "Ustoz tekshiruvi"}</Badge>
              <Badge tone="gray">{entered && e.status === "DRAFT" ? "Baholanmagan" : ESSAY_STATUS_LABELS[e.status]}</Badge>
              <span>{fmtDateTime(e.createdAt)}</span>
              {e.student.username && <span>@{e.student.username}</span>}
              {e.enteredBy && <span>kiritdi: {e.enteredBy}</span>}
            </div>
            <p className="text-sm">
              <span className="text-ink-3">Mavzu:</span> <b className="whitespace-pre-wrap">{e.prompt}</b>
            </p>
            {Array.from({ length: e.pages }, (_, n) => (
              <div key={n}>
                <p className="mb-1 text-xs font-bold text-ink-4">{n + 1}-varoq</p>
                <PageImage id={e.id} n={n} />
                {editable && (e.pages > 1 || (!ai && !teacher)) && <RemovePage id={e.id} n={n} graded={!!(ai || teacher)} />}
              </div>
            ))}
            {editable && e.pages < MAX_ESSAY_PAGES && <AddPage id={e.id} />}
            {e.text && <p className="whitespace-pre-wrap rounded-lg bg-surface-2 p-3 text-sm leading-relaxed">{e.text}</p>}
          </div>
          <div className="space-y-4">
            {!ai && !teacher && (
              <p className={`rounded-lg p-3 text-sm ${e.error ? "border border-red-200 bg-red-50 text-red-700" : "bg-surface-2 text-ink-3"}`}>
                {e.error ? `AI tekshira olmadi: ${e.error}` : "Hali baholanmagan"}
              </p>
            )}
            {teacher && <ReviewBlock r={teacher} />}
            {ai && <ReviewBlock r={ai} />}
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Siz kiritgan esse: AI'ga yuborish (AI tekshira olmagan bo'lsa — qayta) */
function EntryCheck({ id, retry }: { id: string; retry: boolean }) {
  const toast = useToast();
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: () => entryApi.check(id),
    onSuccess: () => (
      toast("AI'ga yuborildi"),
      qc.invalidateQueries({ queryKey: ["essay-detail", id] }),
      qc.invalidateQueries({ queryKey: ["essay-log"] }),
      qc.invalidateQueries({ queryKey: ["essay-batch"] })
    ),
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <button className="btn-secondary" disabled={m.isPending} onClick={() => m.mutate()}>
      {m.isPending ? <Spinner /> : <Sparkles size={15} />} {retry ? "AI qayta tekshirsin" : "AI tekshirsin"}
    </button>
  );
}

/** Siz kiritgan esse: noto'g'ri varoq, boshqa o'quvchiga kiritilgan va h.k. Baholangani korzinkaga tushadi */
function DeleteEntry({ id, graded, onDone }: { id: string; graded: boolean; onDone: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: () => entryApi.remove(id),
    onSuccess: (r) => {
      toast(r.trashed ? "Esse korzinkaga olindi: 30 kun ichida tiklash mumkin" : "Esse o'chirildi");
      for (const key of ["essay-log", "essay-batch", "essay-batches", "trash"]) qc.invalidateQueries({ queryKey: [key] });
      onDone();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const label = graded ? "Esse korzinkaga olinsinmi? O'quvchi uni endi ko'rmaydi" : "Esse o'chirilsinmi?";
  return (
    <ConfirmButton className="btn-ghost text-red-600" label={label} onConfirm={() => m.mutate()}>
      {m.isPending ? <Spinner /> : <Trash2 size={15} />} Esseni o'chirish
    </ConfirmButton>
  );
}

/** Varoqlar o'zgardi: rasmlar, esse va guruh ro'yxati yangilanadi */
function usePagesChanged(id: string) {
  const qc = useQueryClient();
  return () => {
    qc.removeQueries({ queryKey: ["essay-page", id] });
    for (const key of ["essay-detail", "essay-batch", "essay-batches"]) qc.invalidateQueries({ queryKey: [key] });
  };
}

function RemovePage({ id, n, graded }: { id: string; n: number; graded: boolean }) {
  const toast = useToast();
  const changed = usePagesChanged(id);
  const m = useMutation({
    mutationFn: () => entryApi.removePage(id, n),
    onSuccess: changed,
    onError: (e) => toast(errMsg(e), "error"),
  });
  const label = graded ? `${n + 1}-varoq o'chirilsinmi? Baho o'zgarmaydi: kerak bo'lsa qayta baholang` : `${n + 1}-varoq o'chirilsinmi?`;
  return (
    <ConfirmButton className="btn-ghost btn-sm mt-1 text-red-600" label={label} onConfirm={() => m.mutate()}>
      {m.isPending ? <Spinner /> : <Trash2 size={14} />} {n + 1}-varoqni o'chirish
    </ConfirmButton>
  );
}

/** To'g'ri varoqni qo'shish (adashib olingani o'rniga) */
function AddPage({ id }: { id: string }) {
  const toast = useToast();
  const changed = usePagesChanged(id);
  const m = useMutation({ mutationFn: (f: File) => entryApi.addPage(id, f), onSuccess: changed, onError: (e) => toast(errMsg(e), "error") });
  return (
    <label className={`btn-secondary btn-sm ${m.isPending ? "pointer-events-none opacity-50" : "cursor-pointer"}`}>
      {m.isPending ? <Spinner /> : <Camera size={14} />} Varoq qo'shish
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        disabled={m.isPending}
        onChange={(ev) => {
          const f = ev.target.files?.[0];
          ev.target.value = "";
          if (f) m.mutate(f);
        }}
      />
    </label>
  );
}

function PageImage({ id, n }: { id: string; n: number }) {
  const img = useQuery({ queryKey: ["essay-page", id, n], queryFn: () => api.essayPage(id, n), staleTime: Infinity, gcTime: 10 * 60_000 });
  if (img.isPending)
    return (
      <div className="flex h-48 items-center justify-center rounded-xl bg-surface-3">
        <Spinner className="text-ink-4" />
      </div>
    );
  if (!img.data)
    return (
      <div className="flex h-20 items-center justify-center gap-2 rounded-xl bg-surface-3 text-sm text-ink-3">
        <ImageOff size={16} /> Rasm yuklanmadi
      </div>
    );
  return <img src={img.data} alt={`${n + 1}-varoq`} className="w-full rounded-xl" />;
}

function ReviewBlock({ r }: { r: EssayReviewView }) {
  const isAi = r.source === "AI";
  return (
    <section className="rounded-xl border border-line p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${isAi ? "bg-brand-soft text-brand-dark" : "bg-amber-100 text-amber-800"}`}>
          {isAi ? <Bot size={16} /> : <UserCheck size={16} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-extrabold">{isAi ? "AI bahosi" : `Ustoz bahosi${r.reviewer ? ` · ${r.reviewer}` : ""}`}</p>
          <p className="text-xs text-ink-3">{fmtDateTime(r.createdAt)}</p>
        </div>
        <Badge tone={scoreTone(r.totalScore)}>
          {formatScore(r.totalScore)} / {r.maxScore}
        </Badge>
      </div>
      {r.special && (
        <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">Baholanmadi: {r.special.label}</p>
      )}
      {r.criteria.length > 0 && (
        <ul className="divide-y divide-line rounded-lg border border-line text-sm">
          {r.criteria.map((c) => (
            <li key={c.key} className="px-3 py-2">
              <div className="flex justify-between gap-3">
                <span className="font-semibold">{c.label}</span>
                <b className={c.score < c.max / 2 ? "text-red-600" : c.score < c.max ? "text-amber-700" : "text-emerald-700"}>
                  {formatScore(c.score)} / {c.max}
                </b>
              </div>
              {c.comment && <p className="mt-0.5 text-xs text-ink-3">{c.comment}</p>}
            </li>
          ))}
        </ul>
      )}
      {r.feedback && (
        <div className="mt-3">
          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-ink-3">Umumiy xulosa</p>
          <p className="whitespace-pre-wrap text-sm text-ink-2">{r.feedback}</p>
        </div>
      )}
      {r.mistakes.length > 0 && (
        <div className="mt-3">
          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-ink-3">Topilgan xatolar ({r.mistakes.length})</p>
          <ul className="space-y-1.5 text-sm">
            {r.mistakes.map((m, i) => (
              <li key={i} className="rounded-lg bg-surface-2 px-3 py-2">
                <span className="text-red-600 line-through">{m.wrong}</span> → <span className="font-semibold text-emerald-700">{m.right}</span>
                {m.note && <p className="mt-0.5 text-xs text-ink-3">{m.note}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {r.tips.length > 0 && (
        <div className="mt-3">
          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-ink-3">Tavsiyalar</p>
          <ul className="space-y-1.5 text-sm">
            {r.tips.map((t, i) => (
              <li key={i} className="rounded-lg bg-surface-2 px-3 py-2">
                {t.focus && <b className="block text-ink">{t.focus}</b>}
                <span className="text-ink-2">{t.text}</span>
                {t.example && <p className="mt-1 border-l-2 border-brand pl-2 text-xs italic text-ink-3">{t.example}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
