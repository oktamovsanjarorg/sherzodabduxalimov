import { errorTypeLabel, type EssayAnnotations, type PageAnnotations } from "@onatili/shared";
import { Card, CardHead, SheetImage, Tag, type SheetMark } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { PageOverlay } from "../../components/Marked";
import { PageViewer } from "../../components/PageViewer";
import { api } from "../../lib/api";

const EMPTY: PageAnnotations = { strokes: [], marks: [] };

/** Ustoz belgisi: xato turi varaqdagi nuqta ustida (izoh varaq ichiga sig'maydi) */
const toMarks = (a: PageAnnotations): SheetMark[] => a.marks.map((m) => ({ x: m.x, y: m.y, label: errorTypeLabel(m.type).toLowerCase() }));

/** Varaq rasmi (serverdan, bir marta) va uning nisbati: belgilar rasmning oʻzida turadi */
function useSheet(id: string, n: number) {
  const img = useQuery({ queryKey: ["essay-page", id, n], queryFn: () => api.essayPage(id, n), staleTime: Infinity });
  const [ratio, setRatio] = useState<number | undefined>();
  useEffect(() => {
    if (!img.data) return;
    const el = new Image();
    el.onload = () => setRatio(el.naturalHeight / el.naturalWidth || undefined);
    el.src = img.data;
  }, [img.data]);
  return { src: img.data, ratio };
}

/** Varaq: yuklanguncha chiziqli daftar, soʻng rasm va belgilar. `onOpen` berilsa bosilganda kattalashadi */
export function EssaySheet({ id, n, anno = EMPTY, thumb, onOpen }: { id: string; n: number; anno?: PageAnnotations; thumb?: boolean; onOpen?: () => void }) {
  const { src, ratio } = useSheet(id, n);
  return (
    <SheetImage src={src} alt={`${n + 1}-varaq`} marks={toMarks(anno)} ratio={ratio} thumb={thumb} onClick={onOpen}>
      {anno.strokes.length > 0 && <PageOverlay a={{ strokes: anno.strokes, marks: [] }} ratio={ratio ?? 4 / 3} />}
    </SheetImage>
  );
}

/**
 * Yuborilgan varaqlar. Ustoz belgilagan boʻlsa — ustozniki, aks holda AI belgilari (taxminiy).
 * Bosilsa varaq butun ekranda: ikki barmoq bilan kattalashtiriladi.
 */
export function SheetsSection({ id, pages, anno, source }: { id: string; pages: number; anno: EssayAnnotations | null; source: "TEACHER" | "AI" | null }) {
  const [open, setOpen] = useState<number | null>(null);
  if (pages <= 0) return null;
  const count = anno?.pages.reduce((s, p) => s + p.marks.length, 0) ?? 0;
  const title = !anno ? "Yuborilgan varaqlar" : source === "AI" ? "AI belgilagan xatolar" : "Ustoz belgilagan xatolar";
  return (
    <Card data-testid="essay-sheets">
      <CardHead title={title} right={source === "AI" && anno ? <Tag tone="ai">taxminiy</Tag> : undefined} />
      {anno && <p className="mb-2.5 text-ds-sm text-ds-ink2">{count} ta xato belgilangan. Varaqni bossangiz kattalashadi.</p>}
      <div className="grid grid-cols-2 gap-2.5">
        {Array.from({ length: pages }, (_, n) => (
          <EssaySheet key={n} id={id} n={n} anno={anno?.pages[n]} onOpen={() => setOpen(n)} />
        ))}
      </div>
      {open !== null && (
        <PageViewer title={`${open + 1}-varaq`} onClose={() => setOpen(null)}>
          <EssaySheet id={id} n={open} anno={anno?.pages[open]} />
        </PageViewer>
      )}
    </Card>
  );
}
