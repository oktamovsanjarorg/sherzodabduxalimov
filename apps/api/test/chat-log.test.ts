import { describe, expect, it } from "vitest";
import { htmlToText } from "../src/notify/chat-log";
import { cut } from "../src/chat/chat.service";

describe("yozishma yordamchilari", () => {
  it("HTML oddiy matnga", () => {
    expect(htmlToText("✅ <b>Ali</b> &amp; Vali<br>keldi &lt;3")).toBe("✅ Ali & Vali\nkeldi <3");
  });
  it("emoji yarmidan bo'linmaydi", () => {
    expect(cut("ab😀cd", 3)).toBe("ab😀…");
    expect(cut("qisqa", 10)).toBe("qisqa");
  });
});
