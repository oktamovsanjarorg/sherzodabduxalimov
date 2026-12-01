/**
 * Natija faylini import qilishda qaysi formatlar qabul qilinadi: CSV (skaner eksporti) va Excel (.xlsx).
 * PDF, Word va rasmdagi jadvalni aniq o'qib bo'lmaydi (bitta harf xato o'qilsa — ball xato), shuning uchun qabul qilinmaydi.
 */
export type ImportKind = "csv" | "xlsx";

const ASK_EXPORT = "Skaner dasturidan natijani CSV yoki Excel (.xlsx) qilib eksport qiling.";

/** Fayl nomidan: qabul qilinsa turi, bo'lmasa ustozga tushunarli sabab va nima qilish kerakligi */
export function importFileKind(fileName: string): { kind: ImportKind } | { error: string } {
  const ext = /\.([a-z0-9]+)$/i.exec(fileName)?.[1]?.toLowerCase() ?? "";
  if (ext === "csv" || ext === "txt" || ext === "tsv") return { kind: "csv" };
  if (ext === "xlsx") return { kind: "xlsx" };
  if (ext === "xls")
    return { error: "Bu eski Excel (.xls) formati. Faylni Excel'da ochib «Boshqacha saqlash» → «Excel kitobi (.xlsx)» yoki «CSV» qilib saqlang." };
  if (ext === "pdf" || ext === "doc" || ext === "docx" || ext === "rtf" || ext === "odt")
    return { error: `PDF va Word fayldagi jadvalni aniq o'qib bo'lmaydi: bitta harf xato o'qilsa, ball xato chiqadi. ${ASK_EXPORT}` };
  if (["jpg", "jpeg", "png", "webp", "heic"].includes(ext)) return { error: `Rasmdan natijani aniq o'qib bo'lmaydi. ${ASK_EXPORT}` };
  if (ext === "ods" || ext === "numbers") return { error: "Bu jadvalni «Excel (.xlsx)» yoki «CSV» qilib saqlab, qayta yuklang." };
  return { error: `Bu format qabul qilinmaydi. ${ASK_EXPORT}` };
}

/** Fayl ichidan (birinchi baytlar): nomi .csv bo'lsa ham ichi PDF/Word/eski Excel bo'lishi mumkin */
export function importFileMismatch(bytes: Uint8Array, kind: ImportKind): string | null {
  const head = (n: number) => Array.from(bytes.subarray(0, n));
  const is = (sig: number[]) => sig.every((b, i) => bytes[i] === b);
  const zip = is([0x50, 0x4b, 0x03, 0x04]);
  if (is([0x25, 0x50, 0x44, 0x46])) return errorOf("x.pdf");
  if (is([0xd0, 0xcf, 0x11, 0xe0])) return errorOf("x.xls"); // eski Office (.xls/.doc)
  if (kind === "xlsx" && !zip) return "Fayl nomi .xlsx, lekin ichi Excel emas. Excel'da ochib qayta saqlang.";
  if (kind === "csv" && (zip || head(512).includes(0))) return "Fayl nomi .csv, lekin ichi matn emas. Excel bo'lsa, .xlsx nomi bilan yuklang.";
  return null;
}

function errorOf(fileName: string): string | null {
  const r = importFileKind(fileName);
  return "error" in r ? r.error : null;
}

/** Jadvalni (Excel varag'i) CSV matnga: mavjud CSV o'quvchilar o'zgarishsiz ishlashi uchun */
export function tableToCsv(rows: string[][]): string {
  const cell = (v: string) => {
    const s = v.replace(/\r?\n/g, " ");
    return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(",")).join("\n");
}
