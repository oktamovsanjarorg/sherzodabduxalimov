import type { AiFinance, ExpenseInput, ExpenseRow, FinanceSettings, FinanceSummary } from "@onatili/shared";
import { json, request } from "./api";

/** Hisob-kitob API'si (faqat ega) */
export const financeApi = {
  summary: (month: string) => request<FinanceSummary>(`/admin/finance?month=${month}`),
  expenses: (month: string) => request<ExpenseRow[]>(`/admin/finance/expenses?month=${month}`),
  add: (b: ExpenseInput) => request<{ ok: true }>("/admin/finance/expenses", json("POST", b)),
  update: (id: string, b: ExpenseInput) => request<{ ok: true }>(`/admin/finance/expenses/${id}`, json("PUT", b)),
  drop: (id: string) => request<{ ok: true }>(`/admin/finance/expenses/${id}`, { method: "DELETE" }),
  ai: () => request<AiFinance>("/admin/finance/ai"),
  settings: (b: FinanceSettings) => request<AiFinance>("/admin/finance/settings", json("PUT", b)),
};

/** Diagramma ranglari (rang ko'rlikka tekshirilgan, Statistika bilan bir xil) */
export const SERIES = ["#0d9488", "#eb6834", "#6250d6", "#b7791f"] as const;

export const usd = (n: number | null | undefined, digits = 2) => (n === null || n === undefined ? "—" : `$${n.toFixed(n > 0 && n < 0.01 ? 4 : digits)}`);
