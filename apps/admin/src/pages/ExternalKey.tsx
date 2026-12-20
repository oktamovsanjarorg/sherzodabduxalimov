import type { ExternalTestDetail } from "@onatili/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { GitMerge, KeyRound } from "lucide-react";
import { useState } from "react";
import { Modal, Spinner } from "../components/ui";
import { api, errMsg } from "../lib/api";
import { fmtDate } from "../lib/format";
import { useToast } from "../lib/toast";
import { KeyModal } from "./ExternalKeyModal";

/** «Kalit o'zgartirilgan: 25 → B, 30 bekor» */
export function KeyNote({ t }: { t: ExternalTestDetail }) {
  const items = Object.entries(t.keyEdits).sort((a, b) => Number(a[0]) - Number(b[0]));
  if (!items.length) return null;
  return <p className="text-sm text-amber-800">Kalit oʻzgartirilgan: {items.map(([q, k]) => (k === "annul" ? `${q} bekor` : `${q} → ${k}`)).join(", ")}</p>;
}

export function KeyButton({ t, onDone }: { t: ExternalTestDetail; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn-secondary" onClick={() => setOpen(true)}>
        <KeyRound size={15} /> Kalitni tahrirlash
      </button>
      {open && <KeyModal t={t} onClose={() => setOpen(false)} onDone={onDone} />}
    </>
  );
}

const MERGE_INFO =
  "Bir test ikki marta yuklanib qolgan boʻlsa: tanlangan (takror) testdagi esse ballari, varoq rasmlari va ovozli izohlar shu testga koʻchadi, takror test Oʻchirilganlarga tushadi (30 kun ichida tiklash mumkin). Shu testdagi javoblar va test bali oʻzgarmaydi.";

function MergeModal({ t, onClose, onDone }: { t: ExternalTestDetail; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [src, setSrc] = useState("");
  const list = useQuery({ queryKey: ["external"], queryFn: api.externalTests });
  const others = (list.data?.tests ?? []).filter((x) => x.id !== t.id);
  const run = useMutation({
    mutationFn: () => api.externalMerge(t.id, src),
    onSuccess: (r) => {
      toast(
        `${r.moved} ta esse koʻchirildi` +
          (r.conflicts > 0 ? `, ${r.conflicts} tasida ikkala testda ham esse bor edi (shu testdagisi qoldi)` : "") +
          (r.unmatched > 0 ? `, ${r.unmatched} tasi topilmadi` : ""),
      );
      onDone();
      onClose();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <Modal
      title="Takror testni birlashtirish"
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            Bekor qilish
          </button>
          <button className="btn-primary" disabled={!src || run.isPending} onClick={() => run.mutate()}>
            {run.isPending ? <Spinner /> : null} Birlashtirish
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-ink-3">{MERGE_INFO}</p>
        <select className="input" value={src} aria-label="Takror test" onChange={(e) => setSrc(e.target.value)}>
          <option value="">Takror testni tanlang</option>
          {others.map((x) => (
            <option key={x.id} value={x.id}>
              {x.title} · {fmtDate(x.importedAt)}
            </option>
          ))}
        </select>
      </div>
    </Modal>
  );
}

export function MergeButton({ t, onDone }: { t: ExternalTestDetail; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn-secondary" onClick={() => setOpen(true)}>
        <GitMerge size={15} /> Takror testni birlashtirish
      </button>
      {open && <MergeModal t={t} onClose={() => setOpen(false)} onDone={onDone} />}
    </>
  );
}
