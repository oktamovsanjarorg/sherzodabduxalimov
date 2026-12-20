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
import { ConfirmButton, Empty, PageHeader, Spinner } from "../components/ui";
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
  EXTERNAL_TEST: { label: "Offline test", Icon: FileSpreadsheet },
  OFFLINE_PAYMENT: { label: "Offline toʻlov belgisi", Icon: Wallet },
  PARENT_LINK: { label: "Ota-ona ulanishi", Icon: UserRound },
  GOLD_ESSAY: { label: "Sinov toʻplami essesi", Icon: PenLine },
  ESSAY: { label: "Kiritilgan esse", Icon: PenLine },
};
const daysLeft = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));

/** Oʻchirilganlar: o'chirilgan narsalar 30 kun saqlanadi va bir bosishda joyiga tiklanadi */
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
  const purge = useMutation({
    mutationFn: (r: TrashRow) => api.purgeTrash(r.id),
    onSuccess: () => {
      toast("Butunlay oʻchirildi");
      qc.invalidateQueries({ queryKey: ["trash"] });
    },
    onError: (e) => toast(errMsg(e), "error"),
  });

  return (
    <>
      <PageHeader
        title="Oʻchirilganlar"
        subtitle="Oʻchirilgan oʻquvchilar, darslar, savollar, testlar (offline ham), guruhlar, toʻlov belgilari, ota-ona ulanishlari va sinov esselari 30 kun shu yerda turadi. «Tiklash» — barcha maʼlumotlari bilan (natijalar, esse baholari, davomat, toʻlovlar, video) joyiga qaytadi. 30 kundan keyin oʻzi butunlay oʻchadi."
      />
      {list.isPending && <Spinner className="text-ink-4" />}
      {list.isError && <p className="text-sm text-red-600">{errMsg(list.error)}</p>}
      {list.data?.length === 0 && <Empty title="Oʻchirilganlar yoʻq" hint="Oʻchirilgan narsalar shu yerga tushadi." />}
      {!!list.data?.length && (
        <div className="card divide-y divide-line">
          {list.data.map((r) => {
            const k = KIND[r.kind] ?? { label: r.kind, Icon: Trash2 };
            const left = daysLeft(r.purgeAt);
            return (
              <div key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-ink-3">
                  <k.Icon size={17} />
                </span>
                <div className="min-w-0 flex-1 basis-56">
                  <p className="truncate font-semibold">{r.title}</p>
                  <p className="text-xs text-ink-3">
                    {k.label} · oʻchirildi {fmtShortDateTime(r.createdAt)}
                    {r.deletedBy ? ` · ${r.deletedBy}` : ""} · {r.rows} ta yozuv bilan ·{" "}
                    <span className={left <= 3 ? "font-bold text-red-600" : ""}>{left} kundan keyin butunlay oʻchadi</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button className="btn-primary btn-sm" disabled={restore.isPending} onClick={() => restore.mutate(r)}>
                    <RotateCcw size={14} /> Tiklash
                  </button>
                  <ConfirmButton label="Qaytarib boʻlmaydi. Oʻchirilsinmi?" className="btn-ghost btn-sm text-red-600" onConfirm={() => purge.mutate(r)}>
                    <Trash2 size={14} /> Butunlay
                  </ConfirmButton>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
