/**
 * «Ko'rish rejimi»: ega admin paneldan o'quvchi (yoki ota-ona) ilovasini aynan o'zi ko'rgandek ochadi.
 * Admin panel `/#imp=<token>` bilan yuboradi; token qisqa muddatli va faqat o'qish (server yozuvni rad etadi).
 * Token faqat shu oyna (sessionStorage) xotirasida: yopilsa yo'qoladi, havola tarixida qolmasligi uchun hash darhol tozalanadi.
 */
const KEY = "onatili-view-as";
const STAFF_VIEW_KEY = "onatili-staff-view";

function readHash(): string | null {
  try {
    const m = /(?:^#|&)imp=([\w.-]+)/.exec(location.hash);
    const token = m?.[1];
    if (!token) return null;
    sessionStorage.setItem(KEY, token);
    history.replaceState(history.state, "", location.pathname + location.search);
    return token;
  } catch {
    return null;
  }
}

const initial =
  readHash() ??
  (() => {
    try {
      return sessionStorage.getItem(KEY);
    } catch {
      return null;
    }
  })();

/** Ko'rish rejimi tokeni (bo'lsa) */
export const getViewAs = (): string | null => initial;

/** Chiqish: tokenni o'chiradi va ilovani oddiy kirishga qaytaradi (xodim bo'lsa admin panelga o'tadi) */
export function exitViewAs() {
  try {
    sessionStorage.removeItem(KEY);
    sessionStorage.setItem(STAFF_VIEW_KEY, "admin");
  } catch {
    /* maxfiy rejim */
  }
  location.replace("/");
}
