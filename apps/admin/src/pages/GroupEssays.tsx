import type { EssayBatchSummary } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Plus, Users } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Badge, Empty, Field, Modal, Spinner } from "../components/ui";
import { errMsg } from "../lib/api";
import { batchApi } from "../lib/essay-entry-api";
import { fmtShortDateTime } from "../lib/format";
import { useToast } from "../lib/toast";
import { GroupEssayBatch } from "./GroupEssayBatch";

/** Guruh essesi: guruhga bitta mavzu, har o'quvchining varog'i; AI'ga yuborish yoki o'zi baholash ustoz tanlovi */
export function GroupEssays() {
  const [params, setParams] = useSearchParams();
  const open = params.get("batch");
  const setOpen = (id: string | null) => setParams(id ? { tab: "group", batch: id } : { tab: "group" }, { replace: !id });
  const [creating, setCreating] = useState(false);
  const list = useQuery({ queryKey: ["essay-batches"], queryFn: batchApi.list, enabled: !open });
  if (open) return <GroupEssayBatch id={open} onBack={() => setOpen(null)} />;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 text-sm text-ink-3">Guruhni tanlang, mavzuni bir marta yozing, keyin har o'quvchining varog'ini suratga oling.</p>
        <button className="btn-primary" onClick={() => setCreating(true)}>
          <Plus size={16} /> Yangi guruh essesi
        </button>
      </div>
      {list.isPending && <Spinner className="text-ink-4" />}
      {list.data?.length === 0 && <Empty Icon={Users} title="Hali guruh essesi yo'q" hint="«Yangi guruh essesi»ni bosing." />}
      <div className="space-y-2">
        {list.data?.map((b) => (
          <BatchCard key={b.id} b={b} onOpen={() => setOpen(b.id)} />
        ))}
      </div>
      {creating && <NewBatchModal onClose={() => setCreating(false)} onCreated={setOpen} />}
    </>
  );
}

function BatchCard({ b, onOpen }: { b: EssayBatchSummary; onOpen: () => void }) {
  return (
    <button onClick={onOpen} className="card flex w-full items-center gap-3 p-4 text-left transition hover:border-brand">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 font-bold">
          <span className="truncate">{b.groupName}</span>
          {b.publishedAt ? <Badge tone="green">E'lon qilingan</Badge> : b.teacherGraded > 0 && <Badge tone="amber">E'lon qilinmagan</Badge>}
        </p>
        <p className="truncate text-sm text-ink-2">«{b.prompt}»</p>
        <p className="truncate text-xs text-ink-3">
          {fmtShortDateTime(b.createdAt)} · varoqli {b.withPages}/{b.students} · AI {b.aiChecked} · siz baholagan {b.teacherGraded}
        </p>
      </div>
      <ChevronRight size={18} className="shrink-0 text-ink-4" />
    </button>
  );
}

function NewBatchModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const groups = useQuery({ queryKey: ["essay-batch-groups"], queryFn: batchApi.groups });
  const [groupId, setGroupId] = useState("");
  const [prompt, setPrompt] = useState("");
  const create = useMutation({
    mutationFn: () => batchApi.create({ groupId, prompt: prompt.trim() }),
    onSuccess: (r) => (qc.invalidateQueries({ queryKey: ["essay-batches"] }), onClose(), onCreated(r.id)),
    onError: (e) => toast(errMsg(e), "error"),
  });
  const footer = (
    <>
      <button className="btn-secondary" onClick={onClose}>
        Bekor qilish
      </button>
      <button className="btn-primary" disabled={!groupId || prompt.trim().length < 10 || create.isPending} onClick={() => create.mutate()}>
        {create.isPending && <Spinner />} Yaratish
      </button>
    </>
  );
  return (
    <Modal title="Yangi guruh essesi" onClose={onClose} footer={footer}>
      <div className="space-y-4">
        <Field label="Guruh">
          <select className="input" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
            <option value="">Tanlang…</option>
            {groups.data?.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} ({g.students} o'quvchi)
              </option>
            ))}
          </select>
        </Field>
        <Field label="Esse mavzusi (vaziyat matni)" hint="Guruhga berilgan mavzuni aynan yozing: AI esse shu mavzuga mosligini tekshiradi.">
          <textarea className="textarea min-h-[110px]" value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={1000} />
        </Field>
      </div>
    </Modal>
  );
}
