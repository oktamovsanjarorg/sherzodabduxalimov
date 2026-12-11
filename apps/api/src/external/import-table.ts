import { BadRequestException } from "@nestjs/common";
import { importFileKind, importFileMismatch } from "@onatili/shared";
import { readXlsx } from "./xlsx-read";

/** Yuklangan Excel yoki CSV fayl → jadval. Noto'g'ri format — tushunarli sabab bilan rad */
export function importTable(d: { fileName: string; base64: string }): string[][] {
  const kind = importFileKind(d.fileName);
  if ("error" in kind) throw new BadRequestException(kind.error);
  const buf = Buffer.from(d.base64, "base64");
  const bad = importFileMismatch(buf, kind.kind);
  if (bad) throw new BadRequestException(bad);
  try {
    return kind.kind === "xlsx" ? readXlsx(buf) : csvRows(buf.toString("utf8"));
  } catch (e) {
    throw new BadRequestException(e instanceof Error ? e.message : "Faylni o'qib bo'lmadi");
  }
}

/** Oddiy CSV/TSV: ajratgich birinchi qatordan */
function csvRows(text: string): string[][] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const sep = (lines[0] ?? "").includes(";") ? ";" : (lines[0] ?? "").includes("\t") ? "\t" : ",";
  return lines.map((l) => l.split(sep).map((c) => c.replace(/^"|"$/g, "").trim()));
}
