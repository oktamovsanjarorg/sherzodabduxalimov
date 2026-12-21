import { RASCH_MIN_SAMPLE, type ExternalPreview, formatScore, importFileKind } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileUp } from "lucide-react";
import { useRef, useState } from "react";
import { Field, Modal, Spinner } from "../components/ui";
import { api, errMsg } from "../lib/api";
import { fmtDate } from "../lib/format";
import { useToast } from "../lib/toast";

type Picked = { fileName: string; base64: string };
const HOW = { username: "username", name: "ism boʻyicha" } as const;
const ACCEPT = ".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Faylni base64 ga (Excel ham, CSV ham: server formatni ichidan tekshiradi) */
async function fileBase64(f: File) {
  const bytes = new Uint8Array(await f.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** «Qaysi testga»: bo'sh qiymat = yangi test (yoki fayl nomi bir xil bo'lsa o'sha test) */
function TargetSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const list = useQuery({ queryKey: ["external"], queryFn: api.externalTests });
  return (
    <Field label="Qaysi testga" hint="Fayl nomi boshqacha boʻlsa ham, tanlangan test yangilanadi: esse ballari yoʻqolmaydi.">
      <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Yangi test (yoki fayl nomi bir xil boʻlsa oʻsha test)</option>
        {list.data?.tests.map((x) => (
          <option key={x.id} value={x.id}>
            {x.title} · {fmtDate(x.importedAt)}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** Offline test natijalarini import qilish: skaner eksporti yoki matritsa, CSV yoki Excel (.xlsx) */

export function ImportModal({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [file, setFile] = useState<Picked | null>(null);
  const [title, setTitle] = useState("");
  const [targetId, setTargetId] = useState("");
  const [preview, setPreview] = useState<ExternalPreview | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const check = useMutation({
    mutationFn: (f: Picked) => api.externalCsvPreview({ ...f, title: title || null, targetId: targetId || undefined }),
    onSuccess: setPreview,
    onError: (e) => toast(errMsg(e), "error"),
  });
  const save = useMutation({
    mutationFn: (f: Picked) => api.externalCsvImport({ ...f, title: title || null, targetId: targetId || undefined }),
    onSuccess: (r) => {
      toast(`Import qilindi: ${r.matched} ta oʻquvchi topildi. Natijani yubormaguningizcha oʻquvchilar koʻrmaydi`);
      qc.invalidateQueries({ queryKey: ["external"] });
      onClose();
      onDone(r.id);
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const found = preview?.rows.filter((r) => r.match).length ?? 0;
  return (
    <Modal
      wide
      title="Test natijalarini import qilish"
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            Bekor qilish
          </button>
          {preview ? (
            <button className="btn-primary" disabled={save.isPending} onClick={() => file && save.mutate(file)}>
              {preview.test.target ? "Yangilash" : "Import qilish"} ({preview.rows.length})
            </button>
          ) : (
            <button className="btn-primary" disabled={check.isPending || !file} onClick={() => file && check.mutate(file)}>
              {check.isPending ? <Spinner /> : null} Tekshirish
            </button>
          )}
        </>
      }
    >
      <div className="space-y-3">
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            const k = importFileKind(f.name);
            setPreview(null);
            setFile(null);
            setBad("error" in k ? k.error : null);
            if (!("error" in k)) setFile({ fileName: f.name, base64: await fileBase64(f) });
          }}
        />
        <button className="btn-secondary w-full" onClick={() => input.current?.click()}>
          <FileUp size={16} /> {file ? file.fileName : "Faylni tanlang (CSV yoki Excel)"}
        </button>
        {bad ? (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{bad}</p>
        ) : (
          <p className="text-xs text-ink-3">
            Qabul qilinadi: CSV va Excel (.xlsx). PDF yoki Word boʻlsa, skaner dasturidan CSV yoki Excel qilib eksport qiling.
          </p>
        )}
        <TargetSelect
          value={targetId}
          onChange={(v) => {
            setTargetId(v);
            setPreview(null);
          }}
        />
        <Field
          label="Test nomi"
          hint="Ikki xil fayl qabul qilinadi: skaner eksporti (Q 1 Marks… va «Sertifikat» boʻlimlari bilan: Milliy sertifikat bali va darajasi hisoblanadi) yoki natijalar saytidagi «Matritsa (CSV)» (faqat toʻgʻri/xato). Boʻsh qoldirsangiz, nom fayldan olinadi."
        >
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Masalan: Mock #3, 15-noyabr" />
        </Field>
      </div>
      {preview && (
        <div className="mt-4 space-y-3">
          <div className="rounded-lg bg-surface-2 p-3 text-sm">
            <p className="font-bold">{preview.test.title}</p>
            <p className="text-ink-3">
              {preview.test.questionCount} savol · {preview.test.participants} qatnashchi · <b className="text-emerald-700">{found} tasi topildi</b>
              {preview.rows.length - found > 0 && <b className="text-amber-700"> · {preview.rows.length - found} tasi topilmadi</b>}
            </p>
            {preview.test.sections.length > 0 && (
              <p className="mt-1 text-ink-3">
                Boʻlimlar: {preview.test.sections.map((s) => `${s.title} (${s.toQ - s.fromQ + 1} katak)`).join(", ")}. Ball Milliy sertifikat shkalasida (Rasch,
                75 dan)
                {preview.test.participants < RASCH_MIN_SAMPLE
                  ? `: qatnashchi ${RASCH_MIN_SAMPLE} tadan kam, shuning uchun savollar qiyinligi hisobga olinmaydi`
                  : ""}
                ; esse bu faylda yoʻq, daraja faqat test qismidan.
              </p>
            )}
            {preview.test.target && (
              <p className="mt-1 text-ink-3">
                «{preview.test.target.title}» yangilanadi: kiritilgan esse ballari va qoʻlda bogʻlaganlaringiz saqlanadi; ilovada oʻzgartirilgan kalit
                tozalanadi (fayldagi kalit olinadi).
              </p>
            )}
          </div>
          <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-lg border border-line text-sm">
            {preview.rows.map((r) => (
              <li key={r.key} className="flex items-center gap-3 px-3 py-2">
                <span className="min-w-0 flex-1 truncate">
                  {r.name}
                  {r.username && <span className="text-ink-4"> @{r.username}</span>}
                </span>
                {r.match ? (
                  <span className="truncate text-xs text-emerald-700">
                    → {r.match.name} ({HOW[r.match.how]})
                  </span>
                ) : (
                  <span className="text-xs text-amber-700">topilmadi</span>
                )}
                {r.scaledScore != null && (
                  <span className="w-20 shrink-0 text-right text-xs text-ink-3">
                    {formatScore(r.scaledScore)} ball{r.grade ? ` · ${r.grade}` : ""}
                  </span>
                )}
                <b className="w-12 text-right">{formatScore(r.percent)}%</b>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}
