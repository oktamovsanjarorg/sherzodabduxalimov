import type { MyEssayDetail } from "@onatili/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { api, ApiError } from "../../lib/api";
import { R } from "../../lib/routes";
import { confirmDialog } from "../../lib/telegram";
import type { FailedActions } from "./EssayStates";

export const errText = (e: unknown) => (e instanceof ApiError ? e.message : "Xatolik: internetni tekshirib, qayta urinib koʻring");

/** Esse sahifasidagi amallar: qayta urinish, bekor qilish, oʻchirish, mavzu bilan qayta yuborish */
export function useEssayActions(e: MyEssayDetail | undefined, teacherOk: boolean) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const id = e?.id ?? "";
  const set = (d: MyEssayDetail) => {
    qc.setQueryData(["essay", d.id], d);
    void qc.invalidateQueries({ queryKey: ["essays"] });
    void qc.invalidateQueries({ queryKey: ["today"] });
  };
  const retry = useMutation({ mutationFn: () => api.retryEssay(id), onSuccess: set });
  const cancel = useMutation({ mutationFn: () => api.cancelEssay(id), onSuccess: set });
  const del = useMutation({
    mutationFn: () => api.deleteEssay(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["essays"] });
      void qc.invalidateQueries({ queryKey: ["essay-config"] });
      navigate(R.essays, { replace: true });
    },
  });
  const failed: FailedActions = {
    retry: () => retry.mutate(),
    retrying: retry.isPending,
    retryError: retry.isError ? errText(retry.error) : null,
    // Varaqlar serverda AI uchun saqlangan, ustozga esa yangi esse bilan boriladi: mavzu tayyor, varaqlar qayta olinadi
    resend: (mode) => navigate(R.essayNew, { state: { prompt: e?.prompt, mode } }),
    remove: () => void confirmDialog("Bu esse oʻchirilsinmi?").then((ok) => ok && del.mutate()),
    teacherOk,
  };
  return {
    set,
    failed,
    cancel: () => void confirmDialog("Tekshiruv bekor qilinsinmi?").then((ok) => ok && cancel.mutate()),
    cancelling: cancel.isPending,
    cancelError: cancel.isError ? errText(cancel.error) : null,
    remove: failed.remove,
    deleting: del.isPending,
  };
}
