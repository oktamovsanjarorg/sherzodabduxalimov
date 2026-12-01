import { BadRequestException } from "@nestjs/common";
import { importFileKind, importFileMismatch, tableToCsv } from "@onatili/shared";
import { readXlsx } from "./xlsx-read";

/**
 * Import fayli matnga: CSV o'zicha, Excel (.xlsx) birinchi varag'i CSV ko'rinishiga keltiriladi
 * (skaner eksporti va matritsa o'quvchilari o'zgarishsiz ishlaydi). Boshqa format — tushunarli sabab bilan rad.
 */
export function importText(d: { fileName: string; content?: string; base64?: string }): string {
  const k = importFileKind(d.fileName);
  if ("error" in k) throw new BadRequestException(k.error);
  if (d.base64 == null) {
    if (k.kind === "xlsx") throw new BadRequestException("Excel faylni qayta tanlang");
    return d.content ?? "";
  }
  const buf = Buffer.from(d.base64, "base64");
  const bad = importFileMismatch(buf, k.kind);
  if (bad) throw new BadRequestException(bad);
  if (k.kind === "csv") return buf.toString("utf8").replace(/^\uFEFF/, "");
  try {
    return tableToCsv(readXlsx(buf));
  } catch (e) {
    throw new BadRequestException(e instanceof Error ? e.message : "Excel faylni o'qib bo'lmadi");
  }
}
