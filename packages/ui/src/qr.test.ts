import jsQR from "jsqr";
import { describe, expect, it } from "vitest";
import { qrPath } from "./qr";

/** Chizilgan kodni kamera kabi o'qiydi */
function read(text: string, scale = 4) {
  const { size, path } = qrPath(text);
  const side = size * scale;
  const pixels = new Uint8ClampedArray(side * side * 4).fill(255);
  for (const [, x, y, w] of path.matchAll(/M(\d+) (\d+)h(\d+)/g))
    for (let py = Number(y) * scale; py < (Number(y) + 1) * scale; py++)
      for (let px = Number(x) * scale; px < (Number(x) + Number(w)) * scale; px++) pixels.fill(0, (py * side + px) * 4, (py * side + px) * 4 + 3);
  return jsQR(pixels, side, side)?.data;
}

describe("qrPath", () => {
  it.each(["https://t.me/sherzodabduxalimovbot?start=s_Ab3-_x9Z", "https://t.me/sherzodabduxalimovbot?start=g_0aZ-_9bY1cX2dW3eV4fU5g"])(
    "%s aynan o'qiladi",
    (url) => expect(read(url)).toBe(url),
  );

  it("chetida to'rt katak bo'sh joy bor", () => {
    const { size, path } = qrPath("https://t.me/bot?start=s_abc");
    const cells = [...path.matchAll(/M(\d+) (\d+)h(\d+)/g)].map(([, x, y, w]) => [Number(x), Number(y), Number(x) + Number(w)] as const);
    expect(Math.min(...cells.map((c) => Math.min(c[0], c[1])))).toBe(4);
    expect(Math.max(...cells.map((c) => Math.max(c[2], c[1] + 1)))).toBe(size - 4);
  });
});
