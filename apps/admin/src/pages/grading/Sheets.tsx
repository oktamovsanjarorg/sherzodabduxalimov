import type { PageAnnotations } from "@onatili/shared";
import { Button, Note, Skeleton } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { ImageOff, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { AnnotationOverlay, PageAnnotator } from "../../components/Annotate";
import { ConfirmButton } from "../../components/ui";
import { errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";
import type { GradeItem } from "./item";

/** Bitta varoq: rasm, ustidagi belgilar; erkin esseda «Belgilash» toʻliq ekranli chizgich */
function Sheet({ item, n }: { item: GradeItem; n: number }) {
  const toast = useToast();
  const [edit, setEdit] = useState<PageAnnotations | null>(null);
  const [ratio, setRatio] = useState(1.4);
  const [saving, setSaving] = useState(false);
  const img = useQuery({ queryKey: ["grade-page", `${item.kind}:${item.id}`, n], queryFn: () => item.loadPage(n), staleTime: Infinity, gcTime: 10 * 60_000 });
  const anno = item.marks[n] ?? { strokes: [], marks: [] };
  if (img.isPending) return <Skeleton className="h-72 w-full rounded-ds-card" />;
  if (!img.data)
    return (
      <div className="flex h-24 items-center justify-center gap-2 rounded-ds-card bg-ds-well text-ds-sm text-ds-ink2">
        <ImageOff size={16} aria-hidden="true" /> Rasm yuklanmadi
      </div>
    );
  const save = async () => {
    if (!edit || !item.editMarks) return;
    setSaving(true);
    try {
      await item.editMarks.save(item.marks.map((p, i) => (i === n ? edit : p)));
      toast("Belgilar saqlandi");
      setEdit(null);
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <div className="relative overflow-hidden rounded-ds-card bg-ds-well">
        <div className="relative mx-auto w-full max-w-[680px]">
          <img
            src={img.data}
            alt={`${n + 1}-varoq`}
            className="block w-full"
            onLoad={(e) => setRatio(e.currentTarget.naturalHeight / e.currentTarget.naturalWidth || 1.4)}
          />
          <AnnotationOverlay a={anno} ratio={ratio} />
        </div>
        <div className="absolute right-2 top-2 flex gap-1.5">
          {item.editMarks && (
            <Button size="sm" onClick={() => setEdit(anno)}>
              <Pencil size={14} aria-hidden="true" /> Belgilash{anno.marks.length ? ` (${anno.marks.length})` : ""}
            </Button>
          )}
          {item.removePage && (
            <ConfirmButton
              className="btn-secondary btn-sm shadow"
              label="Varoq oʻchirilsinmi?"
              onConfirm={() => void item.removePage?.(n).catch((e) => toast(errMsg(e), "error"))}
            >
              <Trash2 size={14} />
            </ConfirmButton>
          )}
        </div>
      </div>
      {edit && (
        <div className="fixed inset-0 z-[70] flex flex-col bg-ds-ground p-3" style={{ paddingTop: "max(12px, var(--safe-top))" }}>
          <div className="mb-2 flex items-center gap-2">
            <p className="flex-1 font-semibold">{n + 1}-varoqni belgilash</p>
            <Button variant="sec" size="sm" onClick={() => setEdit(null)}>
              Bekor qilish
            </Button>
            <Button size="sm" disabled={saving} onClick={() => void save()}>
              Saqlash
            </Button>
          </div>
          <div className="min-h-0 flex-1">
            <PageAnnotator src={img.data} value={edit} onChange={setEdit} />
          </div>
        </div>
      )}
    </>
  );
}

/** Varoqlar ketma-ket: telefonda tepadan pastga, kompyuterda chap ustun */
export function Sheets({ item }: { item: GradeItem }) {
  if (!item.pageCount) return <Note tone="warn">Bu ishda varoq yoʻq: matn «Matn» boʻlimida.</Note>;
  return (
    <div className="flex flex-col gap-3">
      {Array.from({ length: item.pageCount }, (_, n) => (
        <div key={n}>
          <p className="mb-1 text-ds-xs font-semibold text-ds-ink2">{n + 1}-varoq</p>
          <Sheet item={item} n={n} />
        </div>
      ))}
    </div>
  );
}
