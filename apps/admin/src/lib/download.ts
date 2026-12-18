import { api } from "./api";
import { tg } from "./telegram";

/**
 * Imzolangan havola bo'yicha yuklash: brauzer faylni o'zi saqlaydi (Content-Disposition), blob kerak emas.
 * Telegram ichida (Bot API 8.0+) downloadFile, eski versiyada tashqi brauzer (openLink)
 */
export function downloadByLink(path: string, fileName: string) {
  const url = new URL(path, location.origin).href;
  const t = tg();
  if (t?.downloadFile && t.isVersionAtLeast("8.0")) t.downloadFile({ url, file_name: fileName });
  else if (t?.openLink) t.openLink(url);
  else {
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
}

/**
 * Hamma yuklashlar uchun yagona yo'l: server 2 daqiqalik imzolangan havola beradi (kind: "external-results", "export-all"),
 * fayl shu havola bilan yuklanadi. bot=true: fayl adminning Telegram chatiga ham (fon ishida) yuboriladi.
 */
export async function downloadFile(kind: string, fileName: string, id = "") {
  const { url, bot } = await api.downloadLink(kind, id);
  downloadByLink(url, fileName);
  return { fileName, bot };
}

/** Yuklash xabari: bot=true bo'lsa "Botga ham yuborildi" qo'shiladi */
export const downloadedMsg = (r: { fileName: string; bot: boolean }) => `${r.fileName} yuklab olindi${r.bot ? ". Botga ham yuborildi ✅" : ""}`;
