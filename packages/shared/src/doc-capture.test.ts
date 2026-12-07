import { describe, expect, it } from "vitest";
import { A4_RATIO, captureAdvice, guideFrame, isLevel, meanBrightness, screenRectToVideo, toGray } from "./doc-capture";

describe("guideFrame", () => {
  it("tik A4, markazda, ekrandan chiqmaydi", () => {
    const f = guideFrame(390, 844);
    expect(f.h / f.w).toBeCloseTo(A4_RATIO);
    expect(f.x).toBeCloseTo((390 - f.w) / 2);
    expect(f.y).toBeGreaterThanOrEqual(70);
    expect(f.y + f.h).toBeLessThanOrEqual(844 - 150 + 0.001);
  });
  it("past ekranda balandlik cheklaydi", () => {
    const f = guideFrame(390, 600);
    expect(f.h).toBeCloseTo(600 - 150 - 70);
    expect(f.w).toBeLessThan(390 * 0.86);
  });
});

describe("screenRectToVideo", () => {
  it("o'lcham bir xil bo'lsa — o'zi (zaxirasiz)", () => {
    expect(screenRectToVideo({ x: 10, y: 20, w: 100, h: 141 }, 400, 800, 400, 800, 0)).toEqual({ x: 10, y: 20, w: 100, h: 141 });
  });
  it("cover: keng video yon tomondan kesiladi", () => {
    // ekran 400x800, video 1920x1080 → scale = 800/1080, video ekranda 1422 px keng, har yondan 511 px kesilgan
    const r = screenRectToVideo({ x: 0, y: 0, w: 400, h: 800 }, 400, 800, 1920, 1080, 0);
    expect(r.y).toBe(0);
    expect(r.h).toBe(1080);
    expect(r.w).toBe(540);
    expect(r.x).toBe(690);
  });
  it("zaxira video chegarasidan chiqmaydi", () => {
    const r = screenRectToVideo({ x: 0, y: 0, w: 400, h: 800 }, 400, 800, 400, 800, 0.1);
    expect(r).toEqual({ x: 0, y: 0, w: 400, h: 800 });
  });
});

describe("yorug'lik va maslahat", () => {
  it("toGray + meanBrightness", () => {
    const rgba = [255, 255, 255, 255, 0, 0, 0, 255];
    const g = toGray(rgba, 2, 1);
    expect(meanBrightness(g)).toBeCloseTo(127.5, 0);
  });
  it("qiyalik: ma'lumot yo'q bo'lsa tekshirilmaydi", () => {
    expect(isLevel(null)).toBe(true);
    expect(isLevel({ beta: 5, gamma: -8 })).toBe(true);
    expect(isLevel({ beta: 40, gamma: 0 })).toBe(false);
  });
  it("tartib: qorong'i → qiya → ok", () => {
    expect(captureAdvice(40, { beta: 50, gamma: 0 })).toBe("dark");
    expect(captureAdvice(150, { beta: 50, gamma: 0 })).toBe("tilt");
    expect(captureAdvice(150, { beta: 3, gamma: 2 })).toBe("ok");
    expect(captureAdvice(null, null)).toBe("ok");
  });
});
