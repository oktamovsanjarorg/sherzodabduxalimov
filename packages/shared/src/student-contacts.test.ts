import { describe, expect, it } from "vitest";
import { parentNote, linesToRows, parsePhoneRows } from "./student-contacts";

const read = (text: string) => parsePhoneRows(linesToRows(text));
const brief = (text: string) => read(text).rows.map((r) => [r.name, ...r.phones.map((p) => `${p.relation} ${p.phone}`)]);

describe("ota-ona raqamlari ro'yxatini o'qish", () => {
  it("oddiy qatorlar: raqam turli ko'rinishda, tartib raqami ismga qo'shilmaydi", () => {
    expect(brief("1. Aziz Karimov, 90 123 45 67\nG'ulom Qo'chqorov +998 (91) 234-56-78\n\nMadina\tAliyeva\t931112233")).toEqual([
      ["Aziz Karimov", "Ota-ona 901234567"],
      ["G'ulom Qo'chqorov", "Ota-ona 998912345678"],
      ["Madina Aliyeva", "Ota-ona 931112233"],
    ]);
  });

  it("kimniki ekani yozilgan bo'lsa oladi, ikkala raqamni ajratadi", () => {
    expect(brief("Aziz Karimov onasi 90 123 45 67, otasi 91 234 56 78")).toEqual([["Aziz Karimov", "Onasi 901234567", "Otasi 912345678"]]);
    expect(brief("Aziz Karimov 90 123 45 67 91 234 56 78")).toEqual([["Aziz Karimov", "Ota-ona 901234567", "Ota-ona 912345678"]]);
    expect(brief("Aziz Karimov\tOnasi\t901234567")).toEqual([["Aziz Karimov", "Onasi 901234567"]]);
  });

  it("sarlavhali jadval: o'quvchining o'z raqami va ota-ona ismi olinmaydi", () => {
    const { rows } = parsePhoneRows([
      ["№", "Familiya", "Ism", "Guruh", "O'quvchi telefoni", "Onasining ismi", "Onasi tel", "Otasi tel"],
      ["1", "Karimov", "Aziz", "5-guruh", "901110000", "Dilorom", "9.98901234567E+11", "912345678.0"],
    ]);
    expect(rows[0]).toMatchObject({
      name: "Karimov Aziz",
      phones: [
        { relation: "Onasi", phone: "998901234567" },
        { relation: "Otasi", phone: "912345678" },
      ],
    });
    expect(
      parsePhoneRows([
        ["F.I.", "Ota-ona raqami"],
        ["Aziz Karimov", "901234567"],
      ]).rows[0]?.phones,
    ).toEqual([{ relation: "Ota-ona", phone: "901234567" }]);
  });

  it("raqami yoki ismi yo'q qatorlar alohida qaytadi", () => {
    expect(read("Aziz Karimov\n901234567\nJasur 12345").unread).toEqual(["Aziz Karimov", "901234567", "Jasur 12345"]);
  });
});

describe("parentNote: ota-ona ismi yonidagi yozuv", () => {
  it("kimligi va farzandlar soni bo'yicha", () => {
    expect(parentNote(["Aziza"], "Onasi")).toBe("Azizaning onasi");
    expect(parentNote(["Jasur"], "ota")).toBe("Jasurning otasi");
    expect(parentNote(["Jasur"], "Ota-ona")).toBe("Jasurning ota-onasi");
    expect(parentNote(["Jasur", "Aziza"], null)).toBe("Jasur va Azizaning ota-onasi");
    expect(parentNote(["Jasur", "Aziza", "Ali"], "Onasi")).toBe("Jasur va yana 2 oʻquvchining onasi");
    expect(parentNote([], "Onasi")).toBeNull();
  });
});
