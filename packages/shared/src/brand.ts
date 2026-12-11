/**
 * Logo va yuklanish ekrani: bitta manba. Kod yuklanmasdan oldin index.html ichida (vite: bootPlugin),
 * keyin React'dagi LogoLoader'da xuddi shu ko'rinish davom etadi, ekran almashgani bilinmaydi.
 */
export const LOGO_SVG = `<svg class="boot-logo" viewBox="112 112 800 800" aria-hidden="true"><rect x="112" y="112" width="800" height="800" rx="190" fill="#2f7a5b"/><g fill="none" stroke="#fff" stroke-width="38.4" stroke-linecap="round" stroke-linejoin="round"><path d="M512 298 787 422.4 512 547 237 422.4Z"/><path stroke-linecap="butt" d="M342.4 470V608.500Q512 690.5 681.6 608.5V470"/><path d="M512 422.4 371.2 486.4"/><g class="boot-tassel"><path d="M371.2 486.4V688"/><path stroke-width="51.2" d="M371.2 688V748.8"/></g></g><circle cx="512" cy="422.4" r="25.6" fill="#fff"/></svg>`;

/** Logo ostidagi chiziq: yuklanish davom etayotgani */
export const BOOT_INNER = `${LOGO_SVG}<i class="boot-bar"></i>`;

/** To'liq ekranli yuklanish: 12 soniyada ham ochilmasa chiqish yo'li. Faqat CSS: ilova kodi umuman yuklanmasa ham ishlaydi */
export const BOOT_SCREEN = `${BOOT_INNER}<div class="boot-slow"><p>Sekin ochilyapti. Kutib turing yoki qayta yuklang.</p><button type="button" onclick="location.reload()">Qayta yuklash</button></div>`;

/** Shapkaning popugi tebranadi, ostida chiziq yuradi. --boot-d: React davom ettirganda harakat boshidan boshlanmasin */
const BOOT_CSS = `
.boot{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px}
/* Standart: admin panel. Mini App o'z ranglarini --boot-bg/--boot-fg bilan beradi (apps/miniapp/index.html) */
.boot-screen{position:fixed;inset:0;background:var(--boot-bg,#dbe7de);color:var(--boot-fg,#2f7a5b)}
.boot-slow{position:absolute;left:24px;right:24px;bottom:12%;text-align:center;font:500 14px/1.4 system-ui,sans-serif;animation:boot-late .3s 12s both}
.boot-slow p{margin:0 0 12px}
.boot-slow button{border:0;border-radius:12px;padding:12px 20px;background:#0d4a42;color:#fff;font:inherit;font-weight:600}
@keyframes boot-late{from{opacity:0;pointer-events:none}to{opacity:1;pointer-events:auto}}
.boot-logo{display:block;width:96px;height:96px}
.boot-tassel{transform-origin:371.2px 486.4px;animation:boot-swing 1.1s ease-in-out var(--boot-d,0s) infinite alternate}
.boot-bar{display:block;position:relative;overflow:hidden;width:96px;height:4px;border-radius:4px;background:color-mix(in srgb,currentColor 22%,transparent)}
.boot-bar::after{content:"";position:absolute;inset:0 60% 0 0;border-radius:4px;background:currentColor;animation:boot-run 1.1s ease-in-out var(--boot-d,0s) infinite alternate}
/* Tez ochilsa umuman ko'rinmaydi */
.boot-small{gap:14px;animation:boot-show .2s .15s both}
@keyframes boot-show{from{opacity:0}}
.boot-small .boot-logo{width:56px;height:56px}
.boot-small .boot-bar{width:56px;height:3px}
@keyframes boot-swing{from{transform:rotate(-9deg)}to{transform:rotate(9deg)}}
@keyframes boot-run{to{transform:translateX(150%)}}
@media (prefers-reduced-motion:reduce){.boot-tassel{animation:none}.boot-bar::after{animation-duration:3s}}
`;

/** Vite: index.html'dagi bo'sh #boot o'rniga logo va uslubni qo'yadi */
export const bootPlugin = {
  name: "onatili-boot",
  transformIndexHtml: (html: string) =>
    html
      .replace("</head>", `<style>${BOOT_CSS}</style></head>`)
      .replace('<div id="boot"></div>', `<div id="boot" class="boot boot-screen">${BOOT_SCREEN}</div>`),
};
