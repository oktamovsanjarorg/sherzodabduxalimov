import { MAX_ESSAY_PAGES, type EssayConfig, type EssayModeName } from "@onatili/shared";
import { compressImage } from "@onatili/ui/image";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { PickedPhoto } from "../../components/PhotoPicker";
import { api, ApiError } from "../../lib/api";
import { R } from "../../lib/routes";
import { hapticResult } from "../../lib/telegram";

export const MIN_WORDS = 30;
const TRIAL_USED = "Bepul esse ishlatilgan. Yana yuborish uchun «Bugun» sahifasidagi qadamlarni bajaring";
export const wordCount = (t: string) => (t.trim().match(/\S+/g) ?? []).length;

/** Qaysi tekshiruv tanlanishi mumkin va nega mumkin emas (3-qadam kartalarida yoziladi) */
export function modeOptions(c: EssayConfig | undefined, typed: boolean) {
  const left = c ? c.aiDailyLimit - c.aiUsedToday : 0;
  const ai = c?.aiTrialUsed
    ? TRIAL_USED
    : !c?.aiEnabled
      ? "Hozircha oʻchiq"
      : left <= 0
        ? "Bugungi limit tugadi"
        : !typed && !c.aiPhotoEnabled
          ? "Hozircha faqat yozilgan matnni tekshiradi"
          : null;
  const teacher = c?.trialUsed
    ? TRIAL_USED
    : typed
      ? "Ustoz qoʻlyozmani tekshiradi: varaq rasmi kerak"
      : !c?.teacherPriceUzs && !c?.staffPreview
        ? "Tez orada"
        : null;
  return { left, aiOff: ai, teacherOff: teacher };
}

/**
 * Yangi esse: mavzu -> varaqlar -> kim tekshirsin. Hammasi telefonda turadi, serverga faqat oxirida yuboriladi.
 * Internet uzilib qayta bosilsa: avval yaratilgan qoralama va yuklangan rasmlar qayta ishlatiladi.
 */
export function useNewEssay(initial: { prompt?: string; mode?: EssayModeName }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  // Faqat ochilganda olinadi: qoralama yaratilgach sinov «ishlatilgan» bo'ladi, internet qaytganda yangilansa sahifa yopilib qolardi
  const cfg = useQuery({ queryKey: ["essay-config"], queryFn: api.essayConfig, refetchOnWindowFocus: false, refetchOnReconnect: false });
  const [prompt, setPrompt] = useState(initial.prompt ?? "");
  const [typed, setTyped] = useState(false);
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [picked, setPicked] = useState<EssayModeName | null>(initial.mode ?? null);
  const draft = useRef<{ id: string; mode: EssayModeName; uploaded: Set<string> } | null>(null);

  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const opt = modeOptions(cfg.data, typed);
  // Tanlanmagan bo'lsa: bepul AI, u bo'lmasa ustoz. Tanlangani mumkin bo'lmay qolsa (limit tugadi): o'zgaradi
  const ok = (m: EssayModeName) => (m === "AI" ? !opt.aiOff : !opt.teacherOff);
  const mode: EssayModeName | null = picked && ok(picked) ? picked : ok("AI") ? "AI" : ok("TEACHER") ? "TEACHER" : null;
  const cleanWords = wordCount(text);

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
      let d = draft.current;
      if (!d || d.mode !== mode || typed) {
        const e = await api.createEssay({ mode, prompt: prompt.trim(), text: typed ? text : null });
        if (typed) return e;
        d = draft.current = { id: e.id, mode, uploaded: new Set() };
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

  const hasSheets = typed ? cleanWords >= MIN_WORDS : photos.length > 0;
  return {
    cfg: cfg.data,
    cfgPending: cfg.isPending,
    prompt,
    setPrompt,
    typed,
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
