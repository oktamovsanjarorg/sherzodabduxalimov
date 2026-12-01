import { describe, expect, it } from "vitest";
import { importFileKind, importFileMismatch, tableToCsv } from "./import-file";

const bytes = (...b: number[]) => new Uint8Array([...b, ...Array(20).fill(0x41)]);

describe("import fayl formati", () => {
  it("CSV va .xlsx qabul qilinadi, katta-kichik harf farqi yo'q", () => {
    expect(importFileKind("Mock22_2026-09-01.csv")).toEqual({ kind: "csv" });
    expect(importFileKind("natija.XLSX")).toEqual({ kind: "xlsx" });
  });

  it("eski Excel, PDF, Word va rasm: sabab va nima qilish kerakligi", () => {
    expect(importFileKind("a.xls")).toMatchObject({ error: expect.stringMatching(/\.xlsx/) });
    expect(importFileKind("a.pdf")).toMatchObject({ error: expect.stringMatching(/eksport qiling/) });
    expect(importFileKind("a.docx")).toMatchObject({ error: expect.stringMatching(/Word/) });
    expect(importFileKind("a.jpg")).toMatchObject({ error: expect.stringMatching(/Rasmdan/) });
    expect(importFileKind("a")).toMatchObject({ error: expect.any(String) });
  });

  it("nomi boshqa, ichi boshqa bo'lsa ushlanadi", () => {
    expect(importFileMismatch(bytes(0x25, 0x50, 0x44, 0x46), "csv")).toMatch(/PDF/);
    expect(importFileMismatch(bytes(0xd0, 0xcf, 0x11, 0xe0), "xlsx")).toMatch(/\.xls/);
    expect(importFileMismatch(bytes(0x41, 0x42), "xlsx")).toMatch(/Excel emas/);
    expect(importFileMismatch(bytes(0x50, 0x4b, 0x03, 0x04), "csv")).toMatch(/\.xlsx/);
    expect(importFileMismatch(bytes(0x50, 0x4b, 0x03, 0x04), "xlsx")).toBeNull();
    expect(importFileMismatch(new TextEncoder().encode("Ism,1,2\nAli,A,B"), "csv")).toBeNull();
  });

  it("jadval CSV ga: vergul, qo'shtirnoq va qator ko'chishi buzmaydi", () => {
    expect(
      tableToCsv([
        ["Ism", "Q 1"],
        ['Ali, "Vali"', "A\nB"],
      ]),
    ).toBe('Ism,Q 1\n"Ali, ""Vali""",A B');
  });
});
