/**
 * Admin panel bitta standart ko'rinishda: faqat yorug' rejim, iliq tonli palitra (theme-palette.js).
 * Foydalanuvchi qarori (2026-12-04): «Ko'rinish» tanlovi kerak emas. Qorong'i ranglar palitrada qoladi, ishlatilmaydi
 */
export function initTheme() {
  const root = document.documentElement;
  root.dataset.theme = "light";
  const css = getComputedStyle(root);
  const color = (name: string) => `rgb(${css.getPropertyValue(`--c-${name}`).trim().split(/\s+/).join(",")})`;
  // Brauzer/Telegram tepa paneli sahifa foni bilan bir rangda: ilova ekranning o'zidek ko'rinadi
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color("page"));
  window.dispatchEvent(new CustomEvent("onatili-theme", { detail: { navy: color("page"), page: color("page"), surface: color("surface") } }));
}
