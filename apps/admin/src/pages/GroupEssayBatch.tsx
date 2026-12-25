import { MAX_ESSAY_PAGES, type EssayBatchCheckResult, type EssayBatchDetail, type EssayBatchRow, formatScore } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Camera, ChevronRight, Megaphone, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge, ConfirmButton, SearchBox, Spinner } from "../components/ui";
import { LogoLoader } from "@onatili/ui/loader";
import { errMsg } from "../lib/api";
import { fmtShortDateTime } from "../lib/format";
import { batchApi } from "../lib/essay-entry-api";
import { matches } from "../lib/search";
import { useToast } from "../lib/toast";
import { EssayDetailModal, scoreTone } from "./EssayDetail";
import { PageButtons } from "../components/camera/PageButtons";
import { SequentialCamera } from "../components/camera/SequentialCamera";

/** «AI'ga yuborish» natijasi: yuborilmay qolganlarning sababi ham aytiladi */
function checkMessage(r: EssayBatchCheckResult) {
  const parts = [r.queued ? `${r.queued} ta esse AIʼga yuborildi` : "Hech bir esse yuborilmadi"];
  if (r.paused) parts.push(`${r.paused} tasi kutmoqda: AI hisobi toʻxtagan, tiklangach oʻzi tekshiriladi`);
  if (r.failed) parts.push(`${r.failed} tasini yuborib boʻlmadi: birozdan keyin qayta bosing`);
  if (!r.queued && !r.paused && !r.failed) return "Yuboriladigan esse yoʻq";
  return parts.join(". ");
}

/** Bitta guruh essesi: mavzu, o'quvchilar ro'yxati, varaq yuklash, AI'ga yuborish yoki o'zi baholash */
export function GroupEssayBatch({ id, onBack }: { id: string; onBack: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(null);
  const [find, setFind] = useState("");
  const [seq, setSeq] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["essay-batch", id],
    queryFn: () => batchApi.detail(id),
    refetchInterval: (x) => (x.state.data?.rows.some((r) => r.essay?.status === "AI_CHECKING") ? 5000 : false),
  });
  const refresh = () => (qc.invalidateQueries({ queryKey: ["essay-batch", id] }), qc.invalidateQueries({ queryKey: ["essay-batches"] }));
  const check = useMutation({
    mutationFn: () => batchApi.check(id),
    onSuccess: (r) => (toast(checkMessage(r), r.paused || r.failed ? "error" : "ok"), refresh()),
    onError: (e) => toast(errMsg(e), "error"),
  });
  const remove = useMutation({
    mutationFn: () => batchApi.remove(id),
    onSuccess: () => (qc.invalidateQueries({ queryKey: ["essay-batches"] }), onBack()),
    onError: (e) => toast(errMsg(e), "error"),
  });
  if (q.isPending) return <LogoLoader small className="py-24" />;
  if (q.isError) return <p className="text-sm text-red-600">{errMsg(q.error)}</p>;
  const d = q.data;
  const ready = d.rows.filter(
    (r) => r.essay && r.essay.pages > 0 && (r.essay.status === "DRAFT" || r.essay.status === "AI_FAILED") && r.essay.teacher === null,
  ).length;
  const rows = d.rows.filter((r) => matches(find, `${r.name} ${r.phone4 ?? ""}`));
  const empty = d.rows.filter((r) => !r.essay?.pages);
  const cur = seq ? d.rows.find((r) => r.userId === seq) : undefined;
  // Ketma-ket kamera: varaq yuklangach keyingi varaqsiz o'quvchiga o'tadi
  const seqDone = async (files: File[]) => {
    if (!cur || !files.length) return setSeq(null);
    try {
      for (const f of files.slice(0, MAX_ESSAY_PAGES)) await batchApi.addPage(id, cur.userId, f);
    } catch (e) {
      toast(errMsg(e), "error");
    }
    await refresh();
    const after = empty.filter((r) => r.userId !== cur.userId);
    const nextRow = after.find((r) => d.rows.indexOf(r) > d.rows.indexOf(cur)) ?? after[0];
    setSeq(nextRow?.userId ?? null);
    if (!nextRow) toast("Hamma oʻquvchining varagʻi olindi");
  };
  return (
    <div className="space-y-4">
      <button className="btn-ghost btn-sm" onClick={onBack}>
        <ArrowLeft size={16} /> Guruh esselari
      </button>
      <PromptCard d={d} onSaved={refresh} />
      <PublishCard d={d} onDone={refresh} />
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <p className="min-w-0 flex-1 text-sm text-ink-2">
          {d.rows.length} oʻquvchi · varaqli {d.withPages} · AI baholagan {d.aiChecked} · siz baholagan {d.teacherGraded}
        </p>
        {d.withPages === 0 && (
          <ConfirmButton className="btn-ghost btn-sm text-red-600" label="Guruh essesi oʻchirilsinmi?" onConfirm={() => remove.mutate()}>
            <Trash2 size={14} /> Oʻchirish
          </ConfirmButton>
        )}
        <button
          className="btn-primary w-full sm:w-auto"
          disabled={!ready || !d.aiEnabled || check.isPending}
          title={!d.aiEnabled ? "AI tekshiruvi serverda oʻchirilgan" : undefined}
          onClick={() => check.mutate()}
        >
          {check.isPending ? <Spinner /> : <Sparkles size={16} />} AIʼga yuborish{ready ? ` (${ready})` : ""}
        </button>
      </div>
      <p className="text-xs text-ink-3">
        Har oʻquvchining varagʻini suratga oling (koʻpi bilan {MAX_ESSAY_PAGES} ta). AI oʻzidan tekshirmaydi: xohlasangiz «AIʼga yuborish»ni bosing yoki esseni
        ochib oʻzingiz baholang. Oʻquvchilar natijani «Eʼlon qilish»dan keyin koʻradi.
      </p>
      {empty.length > 0 && (
        <button className="btn-secondary w-full sm:w-auto" onClick={() => setSeq(empty[0].userId)}>
          <Camera size={16} /> Ketma-ket suratga olish ({empty.length} ta oʻquvchi)
        </button>
      )}
      {cur && (
        <SequentialCamera
          name={cur.name}
          position={{ n: d.rows.length - empty.length + 1, of: d.rows.length }}
          max={MAX_ESSAY_PAGES}
          onDone={(f) => void seqDone(f)}
        />
      )}
      <SearchBox value={find} onChange={setFind} placeholder="Oʻquvchi ismi yoki telefon oxiri" />
      <div className="card divide-y divide-line overflow-hidden empty:hidden">
        {rows.map((r) => (
          <Row key={r.userId} batchId={id} r={r} onOpen={() => r.essay && setOpen(r.essay.id)} onChanged={refresh} />
        ))}
      </div>
      {open && <EssayDetailModal id={open} onClose={() => (setOpen(null), refresh())} />}
    </div>
  );
}

/** «E'lon qilish»: baholab bo'lgach bosiladi — o'quvchilar natijani ko'radi va botdan xabar oladi */
function PublishCard({ d, onDone }: { d: EssayBatchDetail; onDone: () => void }) {
  const toast = useToast();
  const [ask, setAsk] = useState(false);
  const publish = useMutation({
    mutationFn: () => batchApi.publish(d.id),
    onSuccess: (r) => {
      const parts = [`${r.sent} ta oʻquvchiga natija yuborildi`];
      if (r.noBot) parts.push(`${r.noBot} tasi botga ulanmagan: ulanganda koʻradi`);
      if (r.ungraded) parts.push(`${r.ungraded} tasi hali baholanmagan: baholasangiz oʻzi boradi`);
      toast(parts.join(". "));
      onDone();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  if (d.publishedAt)
    return (
      <div className="card flex items-start gap-3 p-4 text-sm">
        <Megaphone size={18} className="mt-0.5 shrink-0 text-brand" />
        <p className="text-ink-2">
          <b className="text-ink">Eʼlon qilingan</b> · {fmtShortDateTime(d.publishedAt)}. Endi baholagan essengiz oʻquvchiga darhol boradi.
        </p>
      </div>
    );
  const left = d.withPages - d.teacherGraded;
  return (
    <div className="card flex flex-wrap items-center gap-3 p-4">
      <p className="min-w-0 flex-1 basis-60 text-sm text-ink-2">
        <b className="text-ink">Hali eʼlon qilinmagan:</b> oʻquvchilar baholarni koʻrmaydi. Baholab boʻlgach eʼlon qiling — har biriga botdan xabar boradi.
        {left > 0 && d.teacherGraded > 0 && ` ${left} ta varaqli esse hali baholanmagan.`}
      </p>
      {ask ? (
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <span className="text-sm font-semibold">{d.teacherGraded} ta oʻquvchiga natija yuborilsinmi?</span>
          <button className="btn-primary btn-sm" onClick={() => (setAsk(false), publish.mutate())}>
            Ha, yuborish
          </button>
          <button className="btn-ghost btn-sm" onClick={() => setAsk(false)}>
            Yoʻq
          </button>
        </div>
      ) : (
        <button className="btn-primary w-full sm:w-auto" disabled={!d.teacherGraded || publish.isPending} onClick={() => setAsk(true)}>
          {publish.isPending ? <Spinner /> : <Megaphone size={16} />} Eʼlon qilish{d.teacherGraded ? ` (${d.teacherGraded})` : ""}
        </button>
      )}
    </div>
  );
}

function PromptCard({ d, onSaved }: { d: EssayBatchDetail; onSaved: () => void }) {
  const toast = useToast();
  const [edit, setEdit] = useState(false);
  const [text, setText] = useState(d.prompt);
  const save = useMutation({
    mutationFn: () => batchApi.setPrompt(d.id, text.trim()),
    onSuccess: () => (toast("Mavzu saqlandi"), setEdit(false), onSaved()),
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <div className="card space-y-2 p-4">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-60">
          <p className="text-[13px] font-semibold text-ink-4">Guruh essesi</p>
          <h1 className="text-[24px] leading-tight">{d.groupName}</h1>
          {!edit && <p className="mt-1 whitespace-pre-line text-[15px] text-ink-2">«{d.prompt}»</p>}
        </div>
        {!edit && (
          <button className="btn-secondary btn-sm" onClick={() => (setText(d.prompt), setEdit(true))}>
            Mavzuni oʻzgartirish
          </button>
        )}
      </div>
      {edit && (
        <>
          <textarea className="textarea min-h-[100px]" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} />
          <div className="flex gap-2">
            <button className="btn-primary btn-sm" disabled={text.trim().length < 10 || save.isPending} onClick={() => save.mutate()}>
              {save.isPending && <Spinner />} Saqlash
            </button>
            <button className="btn-ghost btn-sm" onClick={() => setEdit(false)}>
              Bekor qilish
            </button>
          </div>
        </>
      )}
    </div>
  );
}

const STATUS: Record<string, string> = { DRAFT: "Baholanmagan", AI_CHECKING: "AI tekshirmoqda", AI_FAILED: "AI tekshira olmadi" };

function Row({ batchId, r, onOpen, onChanged }: { batchId: string; r: EssayBatchRow; onOpen: () => void; onChanged: () => void }) {
  const toast = useToast();
  const e = r.essay;
  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      for (const f of files.slice(0, MAX_ESSAY_PAGES - (e?.pages ?? 0))) await batchApi.addPage(batchId, r.userId, f);
    },
    onSuccess: onChanged,
    onError: (err) => (toast(errMsg(err), "error"), onChanged()),
  });
  // AI tekshirayotgan essega varaq qo'shilmaydi (baholanganiga qo'shsa bo'ladi: adashib olingan varaq o'rniga)
  const locked = e?.status === "AI_CHECKING";
  const full = (e?.pages ?? 0) >= MAX_ESSAY_PAGES || locked;
  const [over, setOver] = useState(false);
  // Kompyuterda: rasm faylini qatorga tashlash
  const drop = (ev: React.DragEvent) => {
    ev.preventDefault();
    setOver(false);
    const files = Array.from(ev.dataTransfer.files).filter((f) => f.type.startsWith("image/"));
    if (files.length && !full) upload.mutate(files);
  };
  return (
    <div
      className={`flex flex-wrap items-center gap-3 px-4 py-3 ${over ? "bg-ds-well outline-dashed outline-2 -outline-offset-2 outline-ds-brand" : ""}`}
      onDragOver={(ev) => (ev.preventDefault(), setOver(!full))}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
    >
      <button className="flex min-w-0 flex-1 basis-48 items-center gap-2 text-left" onClick={onOpen} disabled={!e?.pages}>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">
            {r.name}
            {r.phone4 && <span className="ml-1.5 text-xs font-normal text-ink-3">…{r.phone4}</span>}
            {r.left && <span className="ml-1.5 text-xs font-normal text-ink-3">(guruhdan chiqqan)</span>}
          </span>
          <span className="block text-xs text-ink-3">
            {e?.pages ? `${e.pages} varaq` : "varaq yoʻq"}
            {e && e.ai === null && e.teacher === null && STATUS[e.status] && ` · ${STATUS[e.status]}`}
            {e?.error && ` · ${e.error}`}
            {/* Baholansa ham xabar bormaydi: o'quvchi botga ulanganda natijalar o'zi yuboriladi */}
            {!r.telegram && <span className="text-amber-700"> · botga ulanmagan: natijani ulanganda koʻradi</span>}
          </span>
        </span>
        {!!e?.pages && <ChevronRight size={16} className="shrink-0 text-ink-4" />}
      </button>
      {e?.ai != null && <Badge tone={scoreTone(e.ai)}>AI {formatScore(e.ai)}/24</Badge>}
      {e?.teacher != null && <Badge tone={scoreTone(e.teacher)}>Ustoz {formatScore(e.teacher)}/24</Badge>}
      {!locked && <PageButtons max={MAX_ESSAY_PAGES - (e?.pages ?? 0)} disabled={full} busy={upload.isPending} onFiles={(files) => upload.mutate(files)} />}
    </div>
  );
}
