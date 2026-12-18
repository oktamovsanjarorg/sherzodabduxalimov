import { describe, expect, it } from "vitest";
import { uzText } from "../../../eslint-rules/uz-text.mjs";
import { uz, uzAscii } from "./uz";

describe("uz(): interfeys matni yozuvi", () => {
  it("o' va g' -> ʻ (U+02BB), tutuq belgisi -> ʼ (U+02BC)", () => {
    expect(uz("O'quvchi to'g'ri javob berdi")).toBe("O\u02BBquvchi to\u02BBg\u02BBri javob berdi");
    expect(uz("G'olib: a'lo, ma'lumot, e'lon, san'at")).toBe("G\u02BBolib: a\u02BClo, ma\u02BClumot, e\u02BClon, san\u02BCat");
    expect(uz("Telegram'da, AI'ga")).toBe("Telegram\u02BCda, AI\u02BCga");
  });

  it("boshqa apostrof turlari ham (o‘, o’) to'g'rilanadi; to'g'ri yozilgani o'zgarmaydi", () => {
    expect(uz("o‘quvchi, G’ulom, san’at")).toBe("oʻquvchi, Gʻulom, sanʼat");
    expect(uz("oʼquvchi, maʻlumot")).toBe("oʻquvchi, maʼlumot"); // o'rni almashgan belgilar
    expect(uz(uz("Bo'sh ro'yxat: ma'lumot yo'q"))).toBe(uz("Bo'sh ro'yxat: ma'lumot yo'q"));
  });

  it("so'z oxiridagi gʻ; qo'shtirnoq o'rnidagi apostrofga tegmaydi", () => {
    expect(uz("Hisobda mablag' tugagan, yorug' rejim")).toBe("Hisobda mablagʻ tugagan, yorugʻ rejim");
    expect(uz("status = 'catalog' yoki 'Saqlash' tugmasi")).toBe("status = 'catalog' yoki 'Saqlash' tugmasi");
    expect(uz("5' daqiqa, 'bo'sh'")).toBe("5' daqiqa, 'boʻsh'");
  });

  it("shablon: yozilgan matn o'zgaradi, qo'yilgan ma'lumot (ism, mavzu) aynan qoladi", () => {
    const name = "G'ulom Qo'chqorov";
    const topic = "Ma'naviyat";
    expect(uz`Yangi o'quvchi: ${name}, mavzu: ${topic} (${3} ta bo'lim)`).toBe("Yangi oʻquvchi: G'ulom Qo'chqorov, mavzu: Ma'naviyat (3 ta boʻlim)");
  });

  it("uzAscii: eski yozuvga qaytaradi (AI prompti, eski matn bilan solishtirish)", () => {
    expect(uzAscii("Soʻz qoʻllash, maʼno")).toBe("So'z qo'llash, ma'no");
    expect(uzAscii(uz("To'g'ri: a'lo"))).toBe("To'g'ri: a'lo");
  });

  it("ESLint qoidasi (uz/uz-text) xuddi shu natijani beradi", () => {
    for (const s of [
      "O'quvchi to'g'ri",
      "a'lo ma'lumot",
      "o‘quvchi G’ulom san’at",
      "mablag' tugagan",
      "'catalog' va 'bo'sh'",
      "Telegram'da",
      "oʼquvchi maʻlumot",
    ])
      expect(uzText(s)).toBe(uz(s));
  });
});
