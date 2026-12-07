/**
 * Ustoz/yordamchiga boradigan bot xabarlari uchun Telegram "rich message" (Bot API 10.x, sendRichMessage, html rejimi).
 * Bitta uslub: sarlavha, asosiy ism, ixcham jadval, ogohlantirish va izoh, pastki qator.
 * O'quvchi va ota-onalarga yuborilmaydi: ularda eski Telegram bo'lishi mumkin, oddiy HTML matn qoladi.
 * Hamma qiymatlar chaqiruvchi tomonidan esc() qilingan HTML bo'lishi kerak.
 */
import { esc } from "./telegram";

export interface StaffCard {
  /** Sarlavha: emoji + qisqa nom ("🆕 Yangi o'quvchi") */
  title: string;
  /** Asosiy ism yoki mavzu, qalin */
  subject?: string;
  /** [nomi, qiymati]; qiymat bo'sh bo'lsa qator chiqmaydi */
  rows?: [string, string | null | undefined | false][];
  /** Diqqat talab qiladigan holatlar: alohida iqtibos blokida */
  warnings?: string[];
  /** Oddiy izoh paragraflari */
  notes?: string[];
  /** Kichik pastki qator: keyingi qadam */
  footer?: string;
}

export function staffCardHtml(c: StaffCard): string {
  const rows = (c.rows ?? []).filter((r): r is [string, string] => Boolean(r[1]));
  return [
    `<h3>${c.title}</h3>`,
    c.subject ? `<p><b>${c.subject}</b></p>` : "",
    rows.length ? `<table compact>${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("")}</table>` : "",
    c.warnings?.length ? `<blockquote>${c.warnings.map((w) => `⚠️ ${w}`).join("<br>")}</blockquote>` : "",
    ...(c.notes ?? []).map((n) => `<p>${n}</p>`),
    c.footer ? `<footer>${c.footer}</footer>` : "",
  ].join("");
}

/** Tugma bosilib hal qilingan karta: kim haqida (head, HTML) + natija (oddiy matn), tugmalarsiz */
export function resolvedCardHtml(head: string, result: string): string {
  return `${head ? `<p>${head}</p>` : ""}<p><b>${esc(result)}</b></p>`;
}
