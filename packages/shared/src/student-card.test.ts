import { debtSince } from "./ledger-status";
import { describe, expect, it } from "vitest";
import { appUseLine, attendanceLine, debtText, parentLine, relationOf, studentCalls, parentOfLine } from "./student-card";

const TODAY = "2026-12-25";
const link = (relation: string | null, phone: string | null, status: "PENDING" | "APPROVED" | "REJECTED" = "APPROVED") => ({
  id: "l",
  name: "X",
  relation,
  phone,
  status,
});
const info = (contacts: { relation: "Otasi" | "Onasi" | "Ota-ona" | "Boshqa"; phone: string }[] = []) => ({
  birthDate: null,
  school: null,
  address: null,
  note: null,
  contacts: contacts.map((c) => ({ ...c, name: null })),
});

describe("oʻquvchi kartasi", () => {
  it("qarz: summa va muddati, boshqa yil, hali toʻlamagan, narxi yoʻq", () => {
    const d = { state: "DEBTOR" as const, amountUzs: 350_000, coveredUntil: "2026-12-10", startedOn: "2026-09-01" };
    expect(debtText(d, TODAY)).toEqual({ title: "350\u00a0000\u00a0soʻm toʻlashi kerak", sub: debtSince("2026-12-10", TODAY) });
    expect(debtText({ ...d, coveredUntil: "2025-12-10" }, TODAY).sub).toBe(debtSince("2025-12-10", TODAY));
    expect(debtText({ ...d, coveredUntil: null }, TODAY).sub).toBe(debtSince("2026-09-01", TODAY));
    // Muddati endi oʻtgan, hali qarzdor emas
    expect(debtText({ ...d, state: "DUE" }, TODAY).sub).toBe("Toʻlov muddati 10-dekabrda tugagan");
    expect(debtText({ ...d, state: "DUE", coveredUntil: null }, TODAY).sub).toBe("Oʻqishni 1-sentabrda boshlagan, hali toʻlamagan");
    expect(debtText({ ...d, amountUzs: null }, TODAY).title).toBe("Oylik toʻlovni toʻlashi kerak");
  });

  it("botda oʻzi yozgan qarindoshlik bir koʻrinishga keladi", () => {
    expect(["ota", "Otasi", "dadasi", " OTAM "].map(relationOf)).toEqual(["Otasi", "Otasi", "Otasi", "Otasi"]);
    expect(["ona", "onasi", "oyisi", "mamasi"].map(relationOf)).toEqual(["Onasi", "Onasi", "Onasi", "Onasi"]);
    expect([null, "", "ota-ona", "Ota-onasi"].map(relationOf)).toEqual(["Ota-ona", "Ota-ona", "Ota-ona", "Ota-ona"]);
    expect(["buvisi", "opasi", "Boshqa"].map(relationOf)).toEqual(["Boshqa", "Boshqa", "Boshqa"]);
  });

  it("qoʻngʻiroq: kimga ekani yoziladi, bir raqam ikki marta chiqmaydi, tasdiqlanmagani chiqmaydi", () => {
    const c = studentCalls({
      phone: "+998900001003",
      info: info([{ relation: "Otasi", phone: "90 000 20 03" }]),
      parentList: [link("ota", "+998900002003"), link("ona", "+998900002004"), link("ona", "+998900002005", "PENDING")],
    });
    expect(c.student).toEqual({ label: "Oʻquvchiga", phone: "+998900001003" });
    expect(c.parents.map((p) => p.label)).toEqual(["Otasiga", "Onasiga"]);
    expect(studentCalls({ phone: null, info: info(), parentList: [] })).toEqual({ student: null, parents: [] });
  });

  it("davomat qatori", () => {
    expect(attendanceLine({ present: 13, absent: 1, total: 14 })).toEqual({ sub: "30 kunda 1 marta kelmagan", percent: 93 });
    expect(attendanceLine({ present: 3, absent: 0, total: 3 }).sub).toBe("30 kunda hammasiga kelgan");
    expect(attendanceLine({ present: 0, absent: 0, total: 0 })).toEqual({ sub: "30 kunda belgilanmagan", percent: null });
  });

  it("ota-ona qatori: soʻrov, ulangan, faqat raqam, hech narsa", () => {
    const p = (approved: number, pending: number, contacts: number) => ({ approved, pending, contacts });
    expect(parentLine({ parents: p(1, 0, 0), parentList: [link("ota", null)] })).toBe("Otasi ulangan, xabarlar boradi");
    expect(parentLine({ parents: p(2, 0, 0), parentList: [link("ona", null), link("ota", null)] })).toBe("Ota-onasi ulangan, xabarlar boradi");
    expect(parentLine({ parents: p(1, 1, 0), parentList: [link("ota", null)] })).toBe("Soʻrovi tasdiq kutmoqda");
    expect(parentLine({ parents: p(0, 0, 1), parentList: [link("ota", null, "REJECTED")] })).toBe("Raqami bor, botga ulanmagan");
    expect(parentLine({ parents: p(0, 0, 0), parentList: [] })).toBe("Ulanmagan, raqami ham yoʻq");
  });

  it("ilovada: boʻsh kataklar oʻrniga bitta gap", () => {
    expect(appUseLine({ lessonsCompleted: 0, testsTaken: 0, averagePercent: null })).toBe("Hali dars koʻrmagan va test ishlamagan");
    expect(appUseLine({ lessonsCompleted: 4, testsTaken: 0, averagePercent: null })).toBe("4 ta dars koʻrgan, test ishlamagan");
    expect(appUseLine({ lessonsCompleted: 4, testsTaken: 2, averagePercent: 64 })).toBe("4 ta dars koʻrgan, 2 ta test ishlagan, oʻrtacha 64%");
  });
});

describe("parentOfLine", () => {
  const student = { name: "Kamola Hamidova", groupName: "Du-Chor-Ju 14:00" };
  it("kim kimning ota-onasi bitta gapda", () => {
    expect(parentOfLine("ona", student)).toBe("Kamola Hamidovaning onasi, Du-Chor-Ju 14:00");
    expect(parentOfLine("Dadasi", student)).toBe("Kamola Hamidovaning otasi, Du-Chor-Ju 14:00");
    expect(parentOfLine(null, { ...student, groupName: null })).toBe("Kamola Hamidovaning ota-onasi");
    expect(parentOfLine("amaki", { ...student, groupName: null })).toBe("Kamola Hamidovaning yaqini");
  });
});
