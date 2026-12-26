import { ANNOUNCE_CAPTION_MAX, type AnnounceDetail, type AnnounceInput } from "@onatili/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { errMsg } from "../../lib/api";
import { announceApi } from "../../lib/announce-api";
import { useKept } from "../../lib/kept";
import { useToast } from "../../lib/toast";
import type { Target } from "./useTarget";

export interface DraftFields extends Omit<AnnounceInput, "audience"> {
  /** Saqlangan qoralama yoki rejalashtirilgan eʼlon tahrirlanyapti */
  id: string | null;
  scheduledAt: string | null;
}
export const EMPTY_DRAFT: DraftFields = {
  id: null,
  scheduledAt: null,
  title: "",
  text: "",
  photoFileId: null,
  buttonText: null,
  buttonUrl: null,
  silent: false,
};

/** Nega hozir yuborib boʻlmaydi; hammasi joyida boʻlsa null */
export function draftProblem(f: DraftFields): string | null {
  if (!f.text.trim()) return "Eʼlon matnini yozing";
  if (f.photoFileId && f.text.length > ANNOUNCE_CAPTION_MAX) return `Rasm bilan matn ${ANNOUNCE_CAPTION_MAX} belgidan oshmasin`;
  if (!f.buttonText?.trim() !== !f.buttonUrl) return "Tugmaning yozuvi va havolasini toʻldiring";
  if (f.buttonUrl && !/^(app:\/|https:\/\/\S+\.\S+)/.test(f.buttonUrl)) return "Tugma havolasi https:// bilan boshlansin";
  return null;
}

/** Yozilayotgan eʼlon: matn va qoʻshimchalar, qoralama, sinov va yuborish */
export function useDraft(target: Target) {
  const qc = useQueryClient();
  const toast = useToast();
  /** Boshqa suhbatga oʻtib qaytganda yozib turgani yoʻqolmasin */
  const [f, setF] = useKept("announce-draft", EMPTY_DRAFT);
  const [sent, setSent] = useState(0);
  const set = (p: Partial<DraftFields>) => setF((x) => ({ ...x, ...p }));
  const reset = () => {
    setF(() => EMPTY_DRAFT);
    target.borrow(null);
  };
  const payload = (): AnnounceInput => ({
    title: f.title,
    text: f.text,
    photoFileId: f.photoFileId,
    buttonText: f.buttonText,
    buttonUrl: f.buttonUrl,
    silent: f.silent,
    audience: target.audience,
  });
  const store = async () => {
    const a = f.id ? await announceApi.update(f.id, payload()) : await announceApi.create(payload());
    // Yuborish xato bersa, qayta bosilganda ikkinchi nusxa ochilmasin
    set({ id: a.id });
    return a;
  };
  const fail = (e: unknown) => toast(errMsg(e), "error");
  const refresh = () => void qc.invalidateQueries({ queryKey: ["announcements"] });

  const save = useMutation({
    mutationFn: store,
    onSuccess: (a) => {
      toast(a.status === "SCHEDULED" ? "Saqlandi, belgilangan vaqtda yuboriladi" : "Qoralamaga saqlandi");
      reset();
      refresh();
    },
    onError: fail,
  });
  const discard = useMutation({
    mutationFn: (id: string) => announceApi.remove(id),
    onSuccess: () => {
      toast("Qoralama oʻchirildi");
      reset();
      refresh();
    },
    onError: fail,
  });
  const test = useMutation({
    mutationFn: () => announceApi.test(payload()),
    onSuccess: () => toast("Sinov xabari Telegramʼingizga yuborildi"),
    onError: fail,
  });
  const upload = useMutation({
    mutationFn: async (file: File) => ({ file, id: (await announceApi.uploadPhoto(file)).fileId }),
    onSuccess: ({ file, id }) => {
      qc.setQueryData(["announce-photo", id], URL.createObjectURL(file));
      set({ photoFileId: id });
    },
    onError: fail,
  });
  const send = useMutation({
    mutationFn: async (at: string | null) => announceApi.send((await store()).id, at),
    onSuccess: (_, at) => {
      toast(at ? "Eʼlon rejalashtirildi" : "Eʼlon yuborilmoqda");
      reset();
      setSent((n) => n + 1);
    },
    onError: fail,
    onSettled: refresh,
  });
  /** Qoralama yoki rejalashtirilgan eʼlonni yozish joyiga olish. Yozib turgani yoʻqolmasin: avval qoralamaga saqlanadi */
  const load = async (a: AnnounceDetail) => {
    if (f.id === a.id) return;
    if (f.text.trim() && !f.scheduledAt) {
      try {
        await store();
      } catch (e) {
        return fail(e);
      }
      toast("Yozib turganingiz qoralamaga saqlandi");
      refresh();
    }
    setF(() => ({
      id: a.id,
      scheduledAt: a.status === "SCHEDULED" ? a.scheduledAt : null,
      title: a.title ?? "",
      text: a.text,
      photoFileId: a.photoFileId,
      buttonText: a.buttonText,
      buttonUrl: a.buttonUrl,
      silent: a.silent,
    }));
    target.borrow(a.audience);
  };
  return { f, set, reset, load, save, discard, test, upload, send, sent, problem: draftProblem(f), busy: save.isPending || send.isPending || upload.isPending };
}
export type Draft = ReturnType<typeof useDraft>;
