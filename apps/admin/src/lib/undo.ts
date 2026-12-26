import { useCallback } from "react";
import { errMsg } from "./api";
import { useToast } from "./toast";

/** «Yozildi · Qaytarish»: xato bosilgan boʻlsa bir bosishda qaytadi. `after`: roʻyxatlarni yangilash */
export function useUndoToast() {
  const toast = useToast();
  return useCallback(
    (text: string, undo: () => Promise<unknown>, after: () => void) =>
      toast(text, "ok", {
        label: "Qaytarish",
        onClick: () =>
          void undo()
            .then(() => (toast("Qaytarildi"), after()))
            .catch((e: unknown) => (toast(errMsg(e), "error"), after())),
      }),
    [toast],
  );
}
