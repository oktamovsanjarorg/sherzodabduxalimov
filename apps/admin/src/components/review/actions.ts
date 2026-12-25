import type { NewcomerRow } from "@onatili/shared";
import { useMutation } from "@tanstack/react-query";
import { api, errMsg } from "../../lib/api";
import { useRefreshStudents } from "../../lib/students";
import { useToast } from "../../lib/toast";

type Who = Pick<NewcomerRow, "studentId" | "name">;

/** Yangi kirgan oʻquvchi ustidagi amallar: tugagach roʻyxatlar yangilanadi */
export function useReviewActions(s: Who) {
  const toast = useToast();
  const refresh = useRefreshStudents();
  const onError = (e: unknown) => toast(errMsg(e), "error");
  const done = (msg: string) => {
    toast(msg);
    refresh();
  };
  const accept = useMutation({
    mutationFn: (g: string | null) => api.acceptStudent(s.studentId, g),
    onSuccess: (_r, g) => done(g ? `${s.name} guruhga qoʻshildi` : `${s.name} guruhsiz qoldirildi`),
    onError,
  });
  const block = useMutation({
    mutationFn: () => api.blockStudent(s.studentId, true, "Begona: ustoz oʻquvchisi emas"),
    onSuccess: () => done(`${s.name} bloklandi`),
    onError,
  });
  const del = useMutation({ mutationFn: () => api.deleteStudent(s.studentId, true), onSuccess: () => done(`${s.name} oʻchirildi`), onError });
  const archive = useMutation({
    mutationFn: (on: boolean) => api.reviewBulk({ ids: [s.studentId], action: on ? "archive" : "restore" }),
    onSuccess: (_r, on) => done(on ? `${s.name} arxivga olindi` : `${s.name} navbatga qaytarildi`),
    onError,
  });
  return { accept, block, del, archive, busy: accept.isPending || block.isPending || del.isPending || archive.isPending };
}

/** Birlashtirish. link: roʻyxatdagi (botga kirmagan) yozuv shu hisobga ulanadi; merge: ikkinchi Telegram hisobi oldingisiga qoʻshiladi */
export function useMergeAction(onDone: () => void) {
  const toast = useToast();
  const refresh = useRefreshStudents();
  return useMutation({
    mutationFn: ({ kind, botId, targetId }: { kind: "link" | "merge"; botId: string; targetId: string }) =>
      kind === "link" ? api.linkStudent(botId, targetId) : api.mergeStudent(targetId, botId),
    onSuccess: (r) => {
      toast(`${r.name}: birlashtirildi`);
      refresh();
      onDone();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
}

/** Belgilanganlarning hammasi bir yoʻla (server bir soʻrovda 200 tagacha oladi) */
export function useBulkReview(onDone: () => void) {
  const toast = useToast();
  const refresh = useRefreshStudents();
  return useMutation({
    mutationFn: async (d: { ids: string[]; action: "group" | "none" | "archive" | "restore" | "reject"; groupId?: string }) => {
      const sum = { done: 0, skipped: 0 };
      for (let i = 0; i < d.ids.length; i += 200) {
        const r = await api.reviewBulk({ ...d, ids: d.ids.slice(i, i + 200) });
        sum.done += r.done;
        sum.skipped += r.skipped;
      }
      return sum;
    },
    onSuccess: (r) => {
      toast(`${r.done} oʻquvchi hal qilindi${r.skipped ? `, ${r.skipped} tasi oʻtkazib yuborildi` : ""}`);
      onDone();
    },
    onError: (e) => toast(errMsg(e), "error"),
    // Yarmida uzilsa ham bajarilgani roʻyxatdan ketsin
    onSettled: refresh,
  });
}
