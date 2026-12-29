import { describe, expect, it } from "vitest";
import { canRemind, debtMonths, ledgerBucket, offlinePayState, type OfflinePayState } from "./offline-status";

const s = (p: Partial<Parameters<typeof offlinePayState>[0]> = {}) => ({ coveredUntil: null, startedOn: null, feeUzs: 500_000, ...p });

describe("offline to'lov holati", () => {
  it("to'langan davrning oxirgi kuni ham to'langan, ertasidan muhlat", () => {
    const x = s({ coveredUntil: "2026-12-10" });
    expect(offlinePayState(x, "2026-12-10")).toEqual({ state: "PAID", days: 0 });
    expect(offlinePayState(x, "2026-12-11")).toEqual({ state: "DUE", days: 1 });
  });

  it("5 kun muhlat: 5-kuni hali qarzdor emas, 6-kuni qarzdor", () => {
    expect(offlinePayState(s({ coveredUntil: "2026-12-10" }), "2026-12-15").state).toBe("DUE");
    expect(offlinePayState(s({ coveredUntil: "2026-12-10" }), "2026-12-16")).toEqual({ state: "DEBTOR", days: 6 });
    expect(offlinePayState(s({ startedOn: "2026-12-05" }), "2026-12-10").state).toBe("NEW");
    expect(offlinePayState(s({ startedOn: "2026-12-05" }), "2026-12-11").state).toBe("DEBTOR");
  });

  it("birinchi darsga kelgan yoki hali boshlamagan o'quvchi qarzdor emas", () => {
    expect(offlinePayState(s({ startedOn: "2026-12-11" }), "2026-12-11")).toEqual({ state: "NEW", days: 0 });
    expect(offlinePayState(s({ startedOn: "2026-12-20" }), "2026-12-11")).toEqual({ state: "NEW", days: 0 });
  });

  it("tanaffusdan qaytgan: oxirgi to'lovdan keyingi boshlash sanasi hisobni yangidan boshlaydi", () => {
    const back = s({ coveredUntil: "2026-09-30", startedOn: "2026-12-28" });
    expect(offlinePayState(back, "2026-12-29")).toEqual({ state: "NEW", days: 1 });
    expect(offlinePayState(back, "2027-01-10")).toEqual({ state: "DEBTOR", days: 13 });
    expect(offlinePayState(s({ coveredUntil: "2026-09-30", startedOn: "2026-08-01" }), "2026-12-29").days).toBe(90);
  });

  it("bepul o'quvchi hech qachon qarzdor emas; sanasi yo'q o'quvchi alohida", () => {
    expect(offlinePayState(s({ feeUzs: 0, coveredUntil: "2026-01-01" }), "2026-12-11").state).toBe("FREE");
    expect(offlinePayState(s(), "2026-12-11").state).toBe("NO_START");
    // Narxi noma'lum bo'lsa ham holat hisoblanadi
    expect(offlinePayState(s({ feeUzs: null, startedOn: "2026-11-01" }), "2026-12-11").state).toBe("DEBTOR");
  });

  it("qarz oylari: keyingi oy ham 5 kun muhlatdan keyin qo'shiladi", () => {
    expect([6, 31, 32, 36, 37, 67, 68].map(debtMonths)).toEqual([1, 1, 1, 1, 2, 2, 3]);
  });

  it("ro'yxat bo'limi: ochiq va'da alohida, buzilgani qarzdorlarda", () => {
    const at = (state: OfflinePayState, broken?: boolean) => ({ state, promise: broken === undefined ? null : { date: "2026-12-24", broken } });
    expect(ledgerBucket(at("DEBTOR"))).toBe("DEBTOR");
    expect(ledgerBucket(at("DEBTOR", false))).toBe("PROMISED");
    expect(ledgerBucket(at("DUE", false))).toBe("PROMISED");
    expect(ledgerBucket(at("DUE", true))).toBe("DEBTOR");
    expect([at("DUE"), at("NEW"), at("NO_START"), at("PAID"), at("FREE")].map(ledgerBucket)).toEqual(["WAITING", "WAITING", "NO_START", "PAID", "FREE"]);
  });

  it("eslatma: va'dasi ochiq va muhlat ichidagi o'quvchiga bormaydi", () => {
    const open = { date: "2026-12-28", broken: false };
    const late = { date: "2026-12-20", broken: true };
    expect(canRemind({ state: "DEBTOR", promise: null })).toBe(true);
    expect(canRemind({ state: "DEBTOR", promise: open })).toBe(false);
    expect(canRemind({ state: "DEBTOR", promise: late })).toBe(true);
    expect(canRemind({ state: "DUE", promise: late })).toBe(false);
  });
});
