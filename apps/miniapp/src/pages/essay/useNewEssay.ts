import { MAX_ESSAY_PAGES, chooseEssayMode, essayModeOptions, type EssayModeName } from "@onatili/shared";
import { compressImage } from "@onatili/ui/image";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { PickedPhoto } from "../../components/PhotoPicker";
import { api, ApiError } from "../../lib/api";
import { R } from "../../lib/routes";
import { hapticResult } from "../../lib/telegram";

export const MIN_WORDS = 30;
export const wordCount = (t: string) => (t.trim().match(/\S+/g) ?? []).length;

/**
 * Yangi esse: mavzu -> varaqlar -> kim tekshirsin. Hammasi telefonda turadi, serverga faqat oxirida yuboriladi.
 * Internet uzilib qayta bosilsa: avval yaratilgan qoralama va yuklangan rasmlar qayta ishlatiladi.
 * Matn va rasmlar yonma-yon turadi: telefonda yozgan oʻquvchi ustozni tanlasa varagʻini suratga oladi, AIga qaytsa matni joyida.
 */
export function useNewEssay(initial: { prompt?: string; mode?: EssayModeName }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  // Faqat ochilganda olinadi: qoralama yaratilgach sinov «ishlatilgan» bo'ladi, internet qaytganda yangilansa sahifa yopilib qolardi
  const cfg = useQuery({ queryKey: ["essay-config"], queryFn: api.essayConfig, refetchOnWindowFocus: false, refetchOnReconnect: false });
  const [prompt, setPrompt] = useState(initial.prompt ?? "");
  const [typed, setTypedRaw] = useState(false);
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [picked, setPicked] = useState<EssayModeName | null>(initial.mode ?? null);
  const draft = useRef<{ id: string; mode: EssayModeName; prompt: string; uploaded: Set<string> } | null>(null);

  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const opt = essayModeOptions(cfg.data, { typed, photos: photos.length });
  const mode = chooseEssayMode(opt, picked, typed);
  // 2-qadamda matnmi yoki varaqlarmi: ustoz tanlangan boʻlsa har doim varaqlar
  const textView = typed && picked !== "TEACHER";
  const cleanWords = wordCount(text);

  /** Matn yozishga oʻtsa avvalgi «ustoz» tanlovi bekor: aks holda yozgan matni oʻrniga rasmlari ketardi */
  const setTyped = (v: boolean) => {
    setTypedRaw(v);
    if (v) setPicked(null);
  };

  const addPhotos = async (files: File[]) => {
    setErr(null);
    setPreparing(true);
    try {
      const next: PickedPhoto[] = [];
      for (const f of files) {
        const blob = await compressImage(f, 2200, 0.85);
        next.push({ blob, url: URL.createObjectURL(blob) });
      }
      setPhotos((p) => [...p, ...next].slice(0, MAX_ESSAY_PAGES));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPreparing(false);
    }
  };

  const removePhoto = (i: number) => {
    // Bu rasm avvalgi (uzilgan) urinishda serverga yuklangan bo'lsa: eski qoralama o'chiriladi, keyingi yuborishda yangisi yaratiladi
    const d = draft.current;
    if (d && d.uploaded.has(photos[i].url)) {
      void api.deleteEssay(d.id).catch(() => {});
      draft.current = null;
    }
    URL.revokeObjectURL(photos[i].url);
    setPhotos((p) => p.filter((_, j) => j !== i));
  };

  const send = useMutation({
    mutationFn: async () => {
      if (!mode) throw new Error("Kim tekshirishini tanlang");
      setProgress("Yuborilmoqda…");
      const topic = prompt.trim();
      const asText = typed && mode === "AI";
      let d = draft.current;
      // Uzilgan urinishdan keyin tanlov yoki mavzu oʻzgardi: eski qoralama oʻchiriladi, toʻlov kutayotgan ortiqcha esse qolmasin
      if (d && (asText || d.mode !== mode || d.prompt !== topic)) {
        await api.deleteEssay(d.id).catch((e) => {
          // Yoʻq yoki allaqachon yuborilgan boʻlsa davom etadi; internet yoki server xatosida ikkinchisi yaratilmaydi, qayta bosiladi
          if (!(e instanceof ApiError && [404, 409].includes(e.status))) throw e;
        });
        d = draft.current = null;
      }
      if (asText) return api.createEssay({ mode, prompt: topic, text });
      if (!d) {
        const e = await api.createEssay({ mode, prompt: topic, text: null });
        d = draft.current = { id: e.id, mode, prompt: topic, uploaded: new Set() };
      }
      for (let i = 0; i < photos.length; i++) {
        if (d.uploaded.has(photos[i].url)) continue;
        setProgress(`Varaq yuklanmoqda: ${i + 1}/${photos.length}`);
        await api.addEssayPage(d.id, photos[i].blob);
        d.uploaded.add(photos[i].url);
      }
      return api.finishEssay(d.id);
    },
    onSuccess: (e) => {
      hapticResult("success");
      void qc.invalidateQueries({ queryKey: ["essays"] });
      void qc.invalidateQueries({ queryKey: ["essay-config"] });
      void qc.invalidateQueries({ queryKey: ["today"] });
      navigate(R.essay(e.id), { replace: true });
    },
    onError: (e) => setErr(e instanceof ApiError ? e.message : "Yuborib boʻlmadi. Internetni tekshirib, qayta bosing: yuklangan varaqlar qayta yuklanmaydi."),
    onSettled: () => setProgress(null),
  });

  const hasSheets = textView ? cleanWords >= MIN_WORDS : photos.length > 0;
  return {
    cfg: cfg.data,
    cfgPending: cfg.isPending,
    prompt,
    setPrompt,
    typed,
    textView,
    setTyped,
    text,
    setText,
    photos,
    preparing,
    addPhotos,
    removePhoto,
    mode,
    setMode: setPicked,
    opt,
    err,
    setErr,
    progress,
    send,
    cleanWords,
    topicOk: prompt.trim().length >= 3,
    hasSheets,
  };
}
