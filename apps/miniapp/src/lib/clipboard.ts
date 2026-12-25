import { hapticResult } from "./telegram";

/** Matnni nusxalash (+ tebranish). Baʼzi Telegram webviewʼlarida clipboard API yopiq: eski usul */
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = Object.assign(document.createElement("textarea"), { value: text });
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  hapticResult("success");
}
