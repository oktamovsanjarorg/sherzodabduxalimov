import { describe, expect, it } from "vitest";
import { todayAdvice, type Advice } from "./advisor-types";

const a = (key: string, level: Advice["level"] = "important"): Advice => ({ key, level, area: "payments", title: key, why: "", count: 1 });

describe("todayAdvice: «Bugun»da tepadagi son takrorlanmaydi", () => {
  it("chek va qarzdorlar chiqmaydi, toʻlovga oid yangi gap (sanasi yoʻq) qoladi", () => {
    const all = [a("payments:receipts", "urgent"), a("payments:debtors:g1", "urgent"), a("payments:no-start"), a("parents:missing")];
    expect(todayAdvice(all).map((x) => x.key)).toEqual(["payments:no-start", "parents:missing"]);
  });
  it("gʻoyalar faqat «Hammasi»da", () => {
    expect(todayAdvice([a("essays:criterion:x", "idea")])).toEqual([]);
  });
});
