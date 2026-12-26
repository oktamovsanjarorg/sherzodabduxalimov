import { describe, expect, it } from "vitest";
import { byUrgency, debtSince, ledgerStatus, onePerStudent, owedLabel } from "./ledger-status";
import type { OfflinePayState, PaymentPromise } from "./offline-status";

const today = "2026-12-25";
const row = (state: OfflinePayState, p: Partial<Parameters<typeof ledgerStatus>[0]> = {}) => ({
  state,
  promise: null,
  coveredUntil: null,
  startedOn: null,
  ...p,
});
const text = (r: Parameters<typeof ledgerStatus>[0]) => ledgerStatus(r, today).text;

describe("to'lovlar ro'yxatidagi gap", () => {
  it("qarz qaysi kundan: oxirgi davr oxiri, bo'lmasa boshlagan kuni", () => {
    expect(ledgerStatus(row("DEBTOR", { coveredUntil: "2026-12-10", startedOn: "2026-09-01" }), today)).toEqual({
      text: "10-dekabrdan qarzdor, 15\u00a0kun",
      tone: "bad",
    });
    expect(text(row("DEBTOR", { startedOn: "2026-12-01" }))).toBe("1-dekabrdan qarzdor, 24\u00a0kun");
    expect(text(row("DUE", { coveredUntil: "2026-12-22" }))).toBe("Muddati 22-dekabrda tugagan");
    expect(text(row("PAID", { coveredUntil: "2027-01-10" }))).toBe("10-yanvargacha toʻlagan");
    expect(text(row("NEW", { startedOn: "2026-12-28" }))).toBe("28-dekabrda boshlaydi");
    expect(text(row("NO_START"))).toBe("Boshlagan sanasi yoʻq");
  });

  it("va'da: kunigacha «toʻlaydi», keyin «toʻlamadi»", () => {
    expect(ledgerStatus(row("DEBTOR", { promise: { date: "2026-12-28", broken: false } }), today)).toEqual({ text: "28-dekabrda toʻlaydi", tone: "warn" });
    expect(ledgerStatus(row("DUE", { promise: { date: "2026-12-24", broken: true } }), today)).toEqual({ text: "24-dekabrda toʻlamadi", tone: "bad" });
  });

  it("guruh almashtirgan o'quvchi umumiy ro'yxatda bir marta, hozirgi guruhi bilan", () => {
    const row = (studentId: string, inGroup: boolean, group: string) => ({ studentId, inGroup, group });
    const rows = [row("a", false, "eski"), row("b", true, "eski"), row("a", true, "yangi"), row("c", false, "eski")];
    expect(onePerStudent(rows).map((r) => `${r.studentId}:${r.group}`)).toEqual(["a:yangi", "b:eski", "c:eski"]);
    expect(onePerStudent([...rows].reverse()).filter((r) => r.studentId === "a")).toEqual([row("a", true, "yangi")]);
  });

  it("qancha oy uchun", () => {
    expect(owedLabel({ days: 15, nextPeriodStart: "2026-12-11" })).toEqual({ months: 1, what: "Dekabr uchun" });
    expect(owedLabel({ days: 40, nextPeriodStart: "2026-11-16" })).toEqual({ months: 2, what: "2 oy uchun" });
  });

  it("necha kundan beri qarzdor: bugun, yil almashganda, bir kun", () => {
    expect(debtSince("2026-12-25", today)).toBe("Bugundan qarzdor");
    expect(debtSince("2026-12-24", today)).toBe("24-dekabrdan qarzdor, 1\u00a0kun");
    expect(debtSince("2026-10-31", "2026-12-26")).toBe("31-oktabrdan qarzdor, 56\u00a0kun");
    expect(debtSince("2026-12-31", "2027-01-02")).toContain("2\u00a0kun");
  });

  it("tartib: va'dasini buzgan, eng uzoq qarzdor, va'da berganlar, qolganlar", () => {
    const r = (name: string, state: OfflinePayState, days: number, promise: PaymentPromise | null = null) => ({ name, state, days, promise });
    const list = [
      r("Toʻlagan", "PAID", 0),
      r("Vaʼda 30", "DEBTOR", 40, { date: "2026-12-30", broken: false }),
      r("Qarz 15", "DEBTOR", 15),
      r("Vaʼda 28", "DEBTOR", 10, { date: "2026-12-28", broken: false }),
      r("Qarz 20", "DEBTOR", 20),
      r("Buzgan", "DEBTOR", 8, { date: "2026-12-24", broken: true }),
    ];
    expect(list.sort(byUrgency).map((x) => x.name)).toEqual(["Buzgan", "Qarz 20", "Qarz 15", "Vaʼda 28", "Vaʼda 30", "Toʻlagan"]);
  });
});
