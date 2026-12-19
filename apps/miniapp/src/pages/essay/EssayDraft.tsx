import { MAX_ESSAY_PAGES, type MyEssayDetail } from "@onatili/shared";
import { Button, Note } from "@onatili/ui";
import { compressImage } from "@onatili/ui/image";
import { useMutation, useQueries, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { PageFoot } from "../../components/InnerPage";
import { PhotoPicker } from "../../components/PhotoPicker";
import { api } from "../../lib/api";
import { errText } from "./useEssayActions";

/** Yuborilmay qolgan esse (qoralama): varaqlar serverda; qoʻshish, olib tashlash va yuborish */
export function EssayDraft({ e, onChange }: { e: MyEssayDetail; onChange: (e: MyEssayDetail) => void }) {
  const qc = useQueryClient();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pages = useQueries({
    queries: Array.from({ length: e.pages }, (_, n) => ({ queryKey: ["essay-page", e.id, n], queryFn: () => api.essayPage(e.id, n), staleTime: Infinity })),
  });
  const add = async (files: File[]) => {
    setErr(null);
    setBusy(true);
    try {
      let last = e;
      for (const f of files.slice(0, MAX_ESSAY_PAGES - e.pages)) last = await api.addEssayPage(e.id, await compressImage(f, 2200, 0.85));
      onChange(last);
    } catch (x) {
      setErr(errText(x));
    } finally {
      setBusy(false);
    }
  };
  const remove = useMutation({
    mutationFn: (n: number) => api.removeEssayPage(e.id, n),
    // Rasm o'chirilganda tartib o'zgaradi: eski kesh tozalanadi
    onSuccess: (d) => {
      qc.removeQueries({ queryKey: ["essay-page", e.id] });
      onChange(d);
    },
    onError: (x) => setErr(errText(x)),
  });
  const finish = useMutation({ mutationFn: () => api.finishEssay(e.id), onSuccess: onChange, onError: (x) => setErr(errText(x)) });
  return (
    <>
      <Note tone="warn">Bu esse hali yuborilmagan. Varaqlarni tekshirib, yuboring.</Note>
      <PhotoPicker
        items={pages.map((p, n) => ({ key: `${n}-${e.pages}`, url: p.data }))}
        max={MAX_ESSAY_PAGES}
        busy={busy}
        onAdd={(f) => void add(f)}
        onRemove={(n) => remove.mutate(n)}
      />
      {err && <Note tone="bad">{err}</Note>}
      <PageFoot>
        <Button full disabled={!e.pages || finish.isPending || busy} onClick={() => finish.mutate()}>
          {finish.isPending && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
          {e.mode === "AI" ? "AIʼga yuborish" : "Davom etish: toʻlov"}
        </Button>
      </PageFoot>
    </>
  );
}
