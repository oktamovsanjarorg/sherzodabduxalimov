import type { ChatReceiptStatus } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { errMsg } from "../../lib/api";
import { receiptApi } from "../../lib/receipt-api";
import { useToast } from "../../lib/toast";
import { useLedgerRefresh } from "./useLedger";

/** Botdan kelgan cheklar. Kutayotganlari ochiq sahifada oʻzi yangilanib turadi */
export const useChatReceipts = (status: ChatReceiptStatus = "PENDING", enabled = true) =>
  useQuery({
    queryKey: ["chat-receipts", status],
    queryFn: () => receiptApi.list(status),
    refetchInterval: status === "PENDING" ? 15_000 : false,
    enabled,
  });

/** Chek holati oʻzgarganda: roʻyxat, menyudagi son va toʻlovlar */
export function useReceiptRefresh() {
  const qc = useQueryClient();
  const refreshLedger = useLedgerRefresh();
  return () => {
    for (const key of ["chat-receipts", "dashboard", "chat"]) void qc.invalidateQueries({ queryKey: [key] });
    refreshLedger();
  };
}

/** Qaytarish: yozilgan pulni (`undo`) yoki «Bu chek emas»ni (`restore`). Ikkalasida ham chek yana kutayotganlar ichida */
export function useReceiptBack(id: string) {
  const toast = useToast();
  const refresh = useReceiptRefresh();
  return useMutation({
    mutationFn: (what: "undo" | "restore") => receiptApi[what](id),
    onSuccess: (_r, what) => (toast(what === "undo" ? "Toʻlov bekor qilindi, chek yana kutmoqda" : "Chek qaytarildi"), refresh()),
    onError: (e) => toast(errMsg(e), "error"),
  });
}
