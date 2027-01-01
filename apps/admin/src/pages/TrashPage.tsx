import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  ClipboardList,
  FileQuestion,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GraduationCap,
  Layers,
  PenLine,
  RotateCcw,
  Trash2,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import { Empty, PageHeader, Spinner } from "../components/ui";
import { api, errMsg, type TrashRow } from "../lib/api";
import { fmtShortDateTime } from "../lib/format";
import { useToast } from "../lib/toast";

const KIND: Record<string, { label: string; Icon: typeof Users; open?: (id: string) => string }> = {
  STUDENT: { label: "Oʻquvchi", Icon: GraduationCap },
  LESSON: { label: "Dars", Icon: BookOpen },
  QUESTION: { label: "Savol", Icon: FileQuestion },
  TEST: { label: "Test", Icon: ClipboardList },
  TOPIC: { label: "Mavzu", Icon: Layers },
  COURSE: { label: "Kurs", Icon: FolderOpen },
  GROUP: { label: "Guruh", Icon: Users },
  PASSAGE: { label: "Matn", Icon: FileText },
  EXTERNAL_TEST: { label: "Qogʻoz test", Icon: FileSpreadsheet },
  OFFLINE_PAYMENT: { label: "Guruh toʻlovi belgisi", Icon: Wallet },
  OFFLINE_PART: { label: "Olingan pul", Icon: Wallet },
  PAYMENT: { label: "Toʻlov cheki", Icon: Wallet },
  PARENT_LINK: { label: "Ota-ona ulanishi", Icon: UserRound },
  GOLD_ESSAY: { label: "Sinov toʻplami essesi", Icon: PenLine },
  ESSAY: { label: "Esse", Icon: PenLine },
  ESSAY_BATCH: { label: "Guruh essesi", Icon: PenLine },
  EXPENSE: { label: "Chiqim", Icon: Wallet },
  ANNOUNCEMENT: { label: "Eʼlon", Icon: FileText },
};

/** Oʻchirilganlar: o'chirilgan narsalar muddatsiz saqlanadi va bir bosishda joyiga tiklanadi */
export function TrashPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["trash"], queryFn: api.trash });
  const refreshAll = () => qc.invalidateQueries();
  const restore = useMutation({
    mutationFn: (r: TrashRow) => api.restoreTrash(r.id),
    onSuccess: (_d, r) => {
      toast(`${KIND[r.kind]?.label ?? "Yozuv"} tiklandi: ${r.title}`);
      refreshAll();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });

  return (
    <>
      <PageHeader title="Oʻchirilganlar" subtitle="Hech narsa butunlay oʻchmaydi: istalgan payt tiklaysiz" />
      {list.isPending && <Spinner className="text-ink-4" />}
      {list.isError && <p className="text-sm text-red-600">{errMsg(list.error)}</p>}
      {list.data?.length === 0 && <Empty title="Oʻchirilganlar yoʻq" hint="Oʻchirilgan narsalar shu yerga tushadi." />}
      {!!list.data?.length && (
        <div className="card divide-y divide-line">
          {list.data.map((r) => {
            const k = KIND[r.kind] ?? { label: r.kind, Icon: Trash2 };
            return (
              <div key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-ink-3">
                  <k.Icon size={17} />
                </span>
                <div className="min-w-0 flex-1 basis-56">
                  <p className="font-semibold break-words">{r.title}</p>
                  <p className="text-xs text-ink-3">
                    {k.label} · oʻchirildi {fmtShortDateTime(r.createdAt)}
                    {r.deletedBy ? ` · ${r.deletedBy}` : ""} · {r.rows} ta yozuv bilan
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button className="btn-primary btn-sm" disabled={restore.isPending} onClick={() => restore.mutate(r)}>
                    <RotateCcw size={14} /> Tiklash
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
