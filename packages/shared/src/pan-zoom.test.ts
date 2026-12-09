import { describe, expect, it } from "vitest";
import { ZOOM_MAX, clampPan, zoomAt } from "./pan-zoom";

const view = { width: 400, height: 800 };
const page = { width: 400, height: 560 };

describe("pan-zoom", () => {
  it("barmoq ostidagi joy kattalashganda o'rnida qoladi", () => {
    const t = { scale: 1, x: 0, y: 120 };
    const z = zoomAt(t, 3, 100, 300);
    expect((100 - z.x) / z.scale).toBeCloseTo((100 - t.x) / t.scale);
    expect((300 - z.y) / z.scale).toBeCloseTo((300 - t.y) / t.scale);
  });
  it("masshtab chegaradan chiqmaydi", () => {
    expect(zoomAt({ scale: 1, x: 0, y: 0 }, 0.2, 0, 0).scale).toBe(1);
    expect(zoomAt({ scale: 1, x: 0, y: 0 }, 99, 0, 0).scale).toBe(ZOOM_MAX);
  });
  it("kichik rasm o'rtada, kattasi chetidan uzilmaydi", () => {
    expect(clampPan({ scale: 1, x: 50, y: 0 }, page, view)).toEqual({ scale: 1, x: 0, y: 120 });
    expect(clampPan({ scale: 2, x: 90, y: -900 }, page, view)).toEqual({ scale: 2, x: 0, y: -320 });
  });
});
