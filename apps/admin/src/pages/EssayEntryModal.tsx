import { MAX_ESSAY_PAGES, type EssayEntryStudent } from "@onatili/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Camera, Search, Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Chips, Field, Modal, Spinner } from "../components/ui";
import { errMsg } from "../lib/api";
import { entryApi } from "../lib/essay-entry-api";
import { useToast } from "../lib/toast";

const words = (t: string) => t.match(/\S+/g)?.length ?? 0;

/**
 * O'quvchining essesini offline testsiz kiritish: o'quvchi, mavzu, varoq rasmlari yoki matn.
 * AI faqat «AI tekshirsin» bosilganda ishlaydi; natija «Barcha esselar»da, o'quvchiga ustoz baholagach boradi.
 */
export function EssayEntryModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [student, setStudent] = useState<EssayEntryStudent | null>(null);
  const [prompt, setPrompt] = useState("");
  const [kind, setKind] = useState<"photo" | "text">("photo");
  const [files, setFiles] = useState<File[]>([]);
  const [text, setText] = useState("");
  const [step, setStep] = useState("");
  const body = kind === "text" ? text.trim() : "";
  const valid = !!student && prompt.trim().length >= 10 && (kind === "photo" ? files.length > 0 : words(body) >= 30);

  const send = useMutation({
    mutationFn: async () => {
      if (!student) return;
      setStep("Saqlanmoqda…");
      const e = await entryApi.create({ userId: student.userId, prompt: prompt.trim(), text: body || null });
      try {
        for (const [i, f] of files.entries()) {
          if (kind !== "photo") break;
          setStep(`Varoq yuklanmoqda: ${i + 1}/${files.length}`);
          await entryApi.addPage(e.id, f);
        }
        setStep("AI'ga yuborilmoqda…");
        await entryApi.check(e.id);
      } catch (err) {
        // Chala qolgan qoralama ro'yxatda osilib qolmasin
        await entryApi.remove(e.id).catch(() => 0);
        throw err;
      }
    },
    onSuccess: () => (toast("AI'ga yuborildi. Natija «Barcha esselar»da chiqadi; siz baholaganingizdan keyin o'quvchiga boradi"), onDone(), onClose()),
    onError: (e) => (toast(errMsg(e), "error"), setStep("")),
  });

  const footer = (
    <>
      <button className="btn-secondary" onClick={onClose} disabled={send.isPending}>
        Bekor qilish
      </button>
      <button className="btn-primary" disabled={!valid || send.isPending} onClick={() => send.mutate()}>
        {send.isPending ? <Spinner /> : <Sparkles size={16} />} {send.isPending ? step : "AI tekshirsin"}
      </button>
    </>
  );
  return (
    <Modal title="Esse kiritish" onClose={send.isPending ? () => {} : onClose} footer={footer}>
      <div className="space-y-4">
        <p className="text-sm text-ink-3">
          O'quvchi qog'ozga yozgan yoki sizga yuborgan esse: AI taxminiy baho beradi, yakuniy ballni siz qo'yasiz. O'quvchi esseni siz baholaganingizdan keyin
          ko'radi.
        </p>
        <StudentPick value={student} onChange={setStudent} />
        <Field label="Esse mavzusi (vaziyat matni)" hint="Berilgan mavzuni aynan yozing: AI esse shu mavzuga mosligini tekshiradi.">
          <textarea className="textarea min-h-[90px]" value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={1000} />
        </Field>
        <Chips
          value={kind}
          onChange={setKind}
          options={
            [
              ["photo", "Varoq rasmlari"],
              ["text", "Matn"],
            ] as const
          }
        />
        {kind === "photo" ? (
          <PhotoPick files={files} onChange={setFiles} />
        ) : (
          <Field label={`Esse matni · ${words(text)} so'z`} hint="Kamida 30 so'z.">
            <textarea className="textarea min-h-[200px]" value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
        )}
      </div>
    </Modal>
  );
}

function StudentPick({ value, onChange }: { value: EssayEntryStudent | null; onChange: (s: EssayEntryStudent | null) => void }) {
  const [q, setQ] = useState("");
  const found = useQuery({ queryKey: ["essay-entry-students", q.trim()], queryFn: () => entryApi.students(q.trim()), enabled: q.trim().length >= 2 });
  if (value)
    return (
      <div className="flex items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2">
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{value.name}</p>
          <p className="truncate text-xs text-ink-3">{[value.username && `@${value.username}`, value.group].filter(Boolean).join(" · ") || "guruhsiz"}</p>
        </div>
        <button className="btn-ghost btn-sm" onClick={() => onChange(null)}>
          O'zgartirish
        </button>
      </div>
    );
  return (
    <div>
      <label className="label" htmlFor="essay-entry-student">
        O'quvchi
      </label>
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-4" />
        <input id="essay-entry-student" className="input pl-9" placeholder="Ism, @username yoki telefon" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {found.isFetching && <Spinner className="mt-2 text-ink-4" />}
      {found.data && !found.data.length && <p className="mt-2 text-sm text-ink-3">O'quvchi topilmadi</p>}
      <div className="mt-2 max-h-56 space-y-1 overflow-y-auto empty:hidden">
        {found.data?.map((s) => (
          <button key={s.userId} className="w-full rounded-lg px-3 py-2 text-left hover:bg-surface-2" onClick={() => onChange(s)}>
            <span className="font-semibold">{s.name}</span>
            <span className="ml-2 text-xs text-ink-3">{[s.username && `@${s.username}`, s.group].filter(Boolean).join(" · ")}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function PhotoPick({ files, onChange }: { files: File[]; onChange: (f: File[]) => void }) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const u = files.map((f) => URL.createObjectURL(f));
    setUrls(u);
    return () => u.forEach((x) => URL.revokeObjectURL(x));
  }, [files]);
  const full = files.length >= MAX_ESSAY_PAGES;
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2 empty:hidden sm:grid-cols-4">
        {urls.map((u, i) => (
          <div key={u} className="relative">
            <img src={u} alt={`${i + 1}-varoq`} className="aspect-[3/4] w-full rounded-lg border border-line object-cover" />
            <button
              className="btn-secondary absolute right-1 top-1 h-8 w-8 p-0 shadow"
              aria-label="Varoqni olib tashlash"
              onClick={() => onChange(files.filter((_, j) => j !== i))}
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
      <label className={`btn-secondary btn-sm ${full ? "pointer-events-none opacity-50" : "cursor-pointer"}`}>
        <Camera size={14} /> Varoq qo'shish
        <input
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          disabled={full}
          onChange={(e) => {
            const add = Array.from(e.target.files ?? []);
            e.target.value = "";
            onChange([...files, ...add].slice(0, MAX_ESSAY_PAGES));
          }}
        />
      </label>
      <p className="text-xs text-ink-3">Ko'pi bilan {MAX_ESSAY_PAGES} ta varoq, tartib bilan.</p>
    </div>
  );
}
