import { describe, expect, it } from "vitest";
import { abilityT, calibrate, difficultyWeights, estimateTheta, milliyTestT, raschT } from "./rasch";

/** Ma'lum qiyinlik va qobiliyatlardan simulyatsiya: model ularni qayta tiklay olishi kerak */
function simulate(thetas: number[], bs: number[], seed = 7) {
  let x = seed;
  const rnd = () => (x = (x * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  return thetas.map((t) => bs.map((b) => (rnd() < 1 / (1 + Math.exp(-(t - b))) ? 1 : 0) as 0 | 1));
}

describe("Rasch modeli", () => {
  it("qobiliyat: ko'p yechgan yuqori, qiyin savolni yechish ko'proq ball beradi", () => {
    const b = [-2, -1, 0, 1, 2];
    expect(estimateTheta([1, 1, 1, 1, 0], b)).toBeGreaterThan(estimateTheta([1, 1, 1, 0, 0], b));
    expect(estimateTheta([0, 0, 0, 0, 0], b)).toBeLessThan(-2);
    expect(estimateTheta([1, 1, 1, 1, 1], b)).toBeGreaterThan(2);
  });

  it("JMLE simulyatsiyadagi savol qiyinliklarini tiklaydi", () => {
    const trueB = Array.from({ length: 30 }, (_, i) => -2 + (4 * i) / 29);
    const thetas = Array.from({ length: 400 }, (_, i) => -2.5 + (5 * i) / 399);
    const c = calibrate(simulate(thetas, trueB));
    // Qiyinliklar tartibi va qiymati yaqin (o'rtachasi 0 ga keltirilgan)
    const corr = (() => {
      const m1 = c.b.reduce((s, x) => s + x, 0) / c.b.length;
      const m2 = trueB.reduce((s, x) => s + x, 0) / trueB.length;
      let a = 0,
        d1 = 0,
        d2 = 0;
      c.b.forEach((x, i) => ((a += (x - m1) * (trueB[i] - m2)), (d1 += (x - m1) ** 2), (d2 += (trueB[i] - m2) ** 2)));
      return a / Math.sqrt(d1 * d2);
    })();
    expect(corr).toBeGreaterThan(0.97);
    c.b.forEach((x, i) => expect(Math.abs(x - trueB[i])).toBeLessThan(0.6));
  });

  it("T = 50 + 10Z, test qismi 0..75", () => {
    expect(raschT(0, 0, 1)).toBe(50);
    expect(raschT(1.5, 0, 1)).toBe(65);
    expect(raschT(5, 0, 1)).toBe(75);
    expect(raschT(-9, 0, 1)).toBe(0);
    expect(raschT(1, 0.5, 0.5)).toBe(60);
  });

  it("mutlaq T: guruhga bog'liq emas, teng savollarda C ≈ 43%, A+ ≈ 81%", () => {
    const w = new Array(40).fill(1);
    const share = (k: number) =>
      abilityT(
        Array.from({ length: 40 }, (_, j) => (j < k ? 1 : 0)),
        w,
      );
    expect(share(17)).toBeGreaterThanOrEqual(46 - 1.5); // ≈43% → C chegarasi atrofida
    expect(share(17)).toBeLessThan(50);
    expect(share(32)).toBeLessThan(70); // 80% hali A emas
    expect(share(33)).toBeGreaterThanOrEqual(70); // 82,5% → A+
    expect(share(40)).toBe(75);
    expect(share(0)).toBe(0);
  });
  it("og'irlik: qiyin savol yechgan teng to'g'ri sonda yuqori turadi", () => {
    const w = difficultyWeights([-2, -1, 0, 1, 2]);
    expect(w[4]).toBeGreaterThan(w[0]);
    expect(abilityT([0, 0, 0, 1, 1], w)).toBeGreaterThan(abilityT([1, 1, 0, 0, 0], w));
  });
});

describe("yumshatilgan test bali (milliyTestT)", () => {
  // 49 savol, qiyinliklari -2..2: og'irliklar 0,61..1,65 (kalibrlashdagi eng keng oraliq)
  const L = 49;
  const w = difficultyWeights(Array.from({ length: L }, (_, j) => -2 + (4 * j) / (L - 1)));
  const ones = new Array<number>(L).fill(1);
  const easyFirst = (k: number) => Array.from({ length: L }, (_, j) => (j < k ? 1 : 0)) as (0 | 1)[];
  const hardFirst = (k: number) => Array.from({ length: L }, (_, j) => (j >= L - k ? 1 : 0)) as (0 | 1)[];

  it("hech kim oddiy foizdagi balidan past olmaydi", () => {
    for (let k = 0; k <= L; k++) {
      expect(milliyTestT(easyFirst(k), w)).toBeGreaterThanOrEqual(abilityT(easyFirst(k), ones));
      expect(milliyTestT(hardFirst(k), w)).toBeGreaterThanOrEqual(abilityT(hardFirst(k), ones));
    }
  });

  it("qiyin savol yechgan baribir qo'shimcha oladi", () => {
    expect(milliyTestT(hardFirst(30), w)).toBeGreaterThan(milliyTestT(easyFirst(30), w));
  });

  it("ko'proq to'g'ri javob hech qachon kamroq ball bermaydi; 75 dan oshmaydi", () => {
    let x = 11;
    const rnd = () => (x = (x * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    for (let t = 0; t < 300; t++) {
      const r = Array.from({ length: L }, () => (rnd() < 0.6 ? 1 : 0)) as (0 | 1)[];
      const s = milliyTestT(r, w);
      expect(s).toBeLessThanOrEqual(75);
      const j = r.indexOf(0);
      if (j < 0) continue;
      const more = [...r] as (0 | 1)[];
      more[j] = 1;
      expect(milliyTestT(more, w)).toBeGreaterThanOrEqual(s);
    }
    expect(milliyTestT(easyFirst(L), w)).toBe(75);
  });

  it("49 savollik testda: 37 ta → kamida 65,4 (A), 44 va 45 ta → 75", () => {
    expect(milliyTestT(easyFirst(37), w)).toBe(65.4);
    expect(milliyTestT(easyFirst(44), w)).toBe(75);
    expect(milliyTestT(easyFirst(45), w)).toBe(75);
  });
});
