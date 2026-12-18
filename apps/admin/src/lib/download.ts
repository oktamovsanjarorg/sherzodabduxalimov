import { ApiError } from "./api";
import { loadSession } from "./session";
import { tg } from "./telegram";

/** Avtorizatsiya talab qiladigan faylni yuklab olish (oddiy havola sarlavha yubora olmaydi) */
export async function downloadAuthed(path: string, fallbackName: string) {
  const res = await fetch(`/api${path}`, { headers: { Authorization: `Bearer ${loadSession()?.token}` } });
  if (!res.ok) throw new ApiError(res.status, "Faylni tayyorlab boʻlmadi");
  const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return name;
}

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
