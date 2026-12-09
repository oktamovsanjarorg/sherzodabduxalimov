import { describe, expect, it } from "vitest";
import { resolvedCardHtml, staffCardHtml } from "../src/notify/rich";

describe("ustoz uchun rich karta", () => {
  it("sarlavha, ism, jadval, ogohlantirish, izoh va pastki qator tartibda", () => {
    const html = staffCardHtml({
      title: "🆕 Yangi o'quvchi",
      subject: "Ali Valiyev",
      rows: [
        ["Telefon", "+998901112233"],
        ["Telegram", null],
        ["Ota-ona", "ulanmagan"],
      ],
      warnings: ["Bir", "Ikki"],
      notes: ["Izoh"],
      footer: "Keyingi qadam",
    });
    expect(html).toBe(
      "<h3>🆕 Yangi o'quvchi</h3><p><b>Ali Valiyev</b></p>" +
        "<table compact><tr><td>Telefon</td><td>+998901112233</td></tr><tr><td>Ota-ona</td><td>ulanmagan</td></tr></table>" +
        "<blockquote>⚠️ Bir<br>⚠️ Ikki</blockquote><p>Izoh</p><footer>Keyingi qadam</footer>",
    );
  });

  it("bo'sh qismlar chiqmaydi", () => {
    expect(staffCardHtml({ title: "T", rows: [["A", ""]], warnings: [] })).toBe("<h3>T</h3>");
  });

  it("hal qilingan karta natijani xavfsiz qiladi", () => {
    expect(resolvedCardHtml("<b>Ali</b>", "✅ <A&B> guruhiga qo'shildi")).toBe("<p><b>Ali</b></p><p><b>✅ &lt;A&amp;B&gt; guruhiga qo'shildi</b></p>");
  });
});
