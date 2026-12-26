import { tg } from "./telegram";

/** Havolani yuborish: Telegram ichida chat tanlash oynasi, telefon brauzerida tizimning «Ulashish» oynasi, kompyuterda Telegram sahifasi */
export async function shareLink(url: string, text: string): Promise<void> {
  const page = `https://t.me/share/url?${new URLSearchParams({ url, text })}`;
  const app = tg();
  if (app?.openTelegramLink) return app.openTelegramLink(page);
  if (typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches) {
    try {
      return await navigator.share({ url, text });
    } catch (e) {
      // Oynani oʻzi yopdi: boshqa hech narsa ochilmaydi
      if ((e as Error).name === "AbortError") return;
    }
  }
  window.open(page, "_blank", "noopener");
}

/** Nusxalandimi. Brauzer ruxsat bermasa (eski WebView) false: ustozga «Nusxalandi» deb aytilmaydi */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const el = document.createElement("textarea");
    el.value = text;
    el.style.cssText = "position:fixed;opacity:0;font-size:16px";
    document.body.append(el);
    el.select();
    const ok = document.execCommand("copy");
    el.remove();
    return ok;
  }
}
