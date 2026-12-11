/** telegram-web-app.js beradigan window.Telegram.WebApp ustidan yupqa, tiplangan qatlam. */
type ThemeParams = Partial<
  Record<"bg_color" | "secondary_bg_color" | "section_bg_color" | "text_color" | "hint_color" | "link_color" | "destructive_text_color", string>
>;

interface TgWebApp {
  initData: string;
  version?: string;
  colorScheme: "light" | "dark";
  themeParams: ThemeParams;
  ready(): void;
  expand(): void;
  setHeaderColor(color: string): void;
  setBackgroundColor(color: string): void;
  setBottomBarColor?(color: string): void;
  platform?: string;
  isFullscreen?: boolean;
  requestFullscreen?(): void;
  exitFullscreen?(): void;
  isVerticalSwipesEnabled?: boolean;
  disableVerticalSwipes?(): void;
  enableVerticalSwipes?(): void;
  onEvent(event: "themeChanged" | "fullscreenChanged" | "fullscreenFailed", cb: () => void): void;
  offEvent?(event: "themeChanged" | "fullscreenChanged" | "fullscreenFailed", cb: () => void): void;
  HapticFeedback?: {
    selectionChanged(): void;
    impactOccurred(s: "light" | "medium"): void;
    notificationOccurred(t: "success" | "error" | "warning"): void;
  };
  BackButton: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
  MainButton: {
    setText(t: string): void;
    show(): void;
    hide(): void;
    enable(): void;
    disable(): void;
    showProgress(leaveActive?: boolean): void;
    hideProgress(): void;
    onClick(cb: () => void): void;
    offClick(cb: () => void): void;
  };
  showConfirm?(message: string, cb: (ok: boolean) => void): void;
  openLink?(url: string): void;
  /** Bot API 6.9: foydalanuvchidan raqamini botga ulashishni so'raydi */
  requestContact?(cb?: (shared: boolean) => void): void;
  openTelegramLink?(url: string): void;
  isVersionAtLeast?(v: string): boolean;
}

declare global {
  interface Window {
    Telegram?: { WebApp: TgWebApp };
  }
}

export const tg: TgWebApp | undefined = window.Telegram?.WebApp;

/** Telegram ichida ochilganmi (initData bo'sh bo'lmasa) */
export const isInTelegram = Boolean(tg?.initData);

/**
 * Ilova foni brendniki, o'quvchining Telegram mavzusidan olinmaydi (aks holda ko'k Telegram'da ilova ham ko'k chiqadi).
 * Telegram'dan faqat kunduzgi/tungi rejim olinadi. Qolgan ranglar index.css'da; page va bar o'sha yerdagi
 * --c-surface va --c-section bilan bir xil bo'lishi shart (Telegram paneli ilova foniga ulanib ketadi).
 */
const CHROME = {
  light: { page: "#f3f4f6", bar: "#ffffff" },
  dark: { page: "#111418", bar: "#1c2026" },
  // Xodim admin panelga o'tyapti: Telegram paneli ham boshidanoq admin rangida
  staff: { page: "#dbe7de", bar: "#ffffff" },
} as const;

/** index.html qo'ygan belgi: xodim, admin panelga o'tadi */
let openingAdmin = document.documentElement.dataset.boot === "staff";

function applyTheme() {
  const scheme = tg?.colorScheme === "dark" ? "dark" : "light";
  document.documentElement.dataset.scheme = scheme;
  document.documentElement.dataset.boot = openingAdmin ? "staff" : scheme;
  if (!tg) return;
  const { page, bar } = CHROME[openingAdmin ? "staff" : scheme];
  // Tepa panelga aniq rang berish 6.9 dan; eskisida Telegram mavzusidagi rang qoladi
  if (supports("6.1")) {
    tg.setHeaderColor(supports("6.9") ? page : "secondary_bg_color");
    tg.setBackgroundColor(page);
  }
  if (supports("7.10")) tg.setBottomBarColor?.(bar);
}

/** Admin panelga o'tish boshlandi yoki bekor bo'ldi (xodim emas, o'quvchi ko'rinishi): yuklanish ekrani va Telegram paneli rangi */
export function setOpeningAdmin(on: boolean) {
  if (openingAdmin === on) return;
  openingAdmin = on;
  applyTheme();
}

export function initTelegram() {
  applyTheme();
  if (!tg) return;
  tg.ready();
  tg.expand();
  openDesktopFullscreen();
  tg.onEvent("themeChanged", applyTheme);
}

/** To'liq ekranga o'tish tugashi: admin panelga shu holat bilan o'tiladi */
let fullscreenPending: Promise<void> = Promise.resolve();

/** Telegram'ning kompyuter ilovalari: Windows/Linux (tdesktop), macOS, Unigram. Telegram Web kirmaydi: brauzer o'zi ruxsat bermaydi */
const isTelegramDesktop = () => isInTelegram && /^(tdesktop|macos|unigram)$/.test(tg?.platform ?? "");

/**
 * Kompyuterda ilova kichik oynada emas, butun ekranda ochiladi. Bir ochilishda bir marta so'raladi:
 * foydalanuvchi to'liq ekrandan chiqsa, sahifa yangilanganda yana majburlanmaydi.
 */
function openDesktopFullscreen() {
  if (!tg || !isTelegramDesktop() || !supports("8.0") || tg.isFullscreen) return;
  try {
    if (sessionStorage.getItem("desktop-fullscreen")) return;
    sessionStorage.setItem("desktop-fullscreen", "1");
    fullscreenPending = waitFullscreenChange();
    tg.requestFullscreen?.();
  } catch {
    /* eski klient yoki sessionStorage yopiq */
  }
}
/** Telegram javob bermasa ham 800 ms dan ko'p kutilmaydi */
function waitFullscreenChange(): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      tg?.offEvent?.("fullscreenChanged", done);
      tg?.offEvent?.("fullscreenFailed", done);
      resolve();
    };
    const timer = setTimeout(done, 800);
    tg?.onEvent("fullscreenChanged", done);
    tg?.onEvent("fullscreenFailed", done);
  });
}

export function getInitData(): string | undefined {
  if (tg?.initData) return tg.initData;
  // Lokal dev: brauzerda ochilganda imzolangan test initData (scripts/dev-init-data.ts)
  if (import.meta.env.DEV) return import.meta.env.VITE_DEV_INIT_DATA || undefined;
  return undefined;
}

/** Telegram klienti shu Bot API versiyasini qo'llaydimi (eski klientlarda ba'zi metodlar yo'q) */
const supports = (v: string) => isInTelegram && (tg?.isVersionAtLeast?.(v) ?? false);

export const haptic = () => {
  if (supports("6.1")) tg?.HapticFeedback?.selectionChanged();
};
export const hapticResult = (t: "success" | "error" | "warning") => {
  if (supports("6.1")) tg?.HapticFeedback?.notificationOccurred(t);
};

/** Telegram ichida tasdiqlash oynasi, brauzerda window.confirm */
export function confirmDialog(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (tg?.showConfirm && supports("6.2")) tg.showConfirm(message, resolve);
    else resolve(window.confirm(message));
  });
}

export function openExternal(url: string) {
  if (/^https:\/\/t\.me\//.test(url) && tg?.openTelegramLink) tg.openTelegramLink(url);
  else if (tg?.openLink && isInTelegram) tg.openLink(url);
  else window.open(url, "_blank", "noopener");
}

/** Telegram'ning mobil ilovasi ichidami (Android/iOS webview) */
export const isTelegramMobile = () => isInTelegram && /^(android|ios)$/.test(tg?.platform ?? "");
export const isTelegramAndroid = () => isInTelegram && tg?.platform === "android";

/**
 * Video uchun "immersiv" rejim: Telegram panelini yashiradi (Bot API 8.0) va vertikal swipe'ni o'chiradi
 * (pastga surganda Mini App yopilib ketmasligi uchun). Qaytargan funksiya holatni avvalgidek tiklaydi.
 */
export function enterImmersive(): () => void {
  if (!tg || !isInTelegram) return () => {};
  const wasFull = Boolean(tg.isFullscreen);
  const wasSwipes = tg.isVerticalSwipesEnabled !== false;
  try {
    if (!wasFull && supports("8.0")) tg.requestFullscreen?.();
    if (wasSwipes && supports("7.7")) tg.disableVerticalSwipes?.();
  } catch {
    /* eski klient */
  }
  return () => {
    try {
      if (!wasFull && supports("8.0")) tg.exitFullscreen?.();
      if (wasSwipes && supports("7.7")) tg.enableVerticalSwipes?.();
    } catch {
      /* eski klient */
    }
  };
}

/** To'liq ekranli oynada: pastga surish Mini App'ni yopmasin. Qaytargan funksiya avvalgi holatni tiklaydi */
export function holdVerticalSwipes(): () => void {
  if (!tg || !isInTelegram || !supports("7.7") || tg.isVerticalSwipesEnabled === false) return () => {};
  tg.disableVerticalSwipes?.();
  return () => tg?.enableVerticalSwipes?.();
}

/** O'z raqamini ulashish: Telegram oynasi (6.9+) yoki eski klientlarda bot orqali */
export function requestOwnPhone(botStartPhoneUrl: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (tg?.requestContact && supports("6.9")) tg.requestContact((ok) => resolve(ok));
    else {
      openExternal(botStartPhoneUrl);
      resolve(true);
    }
  });
}

/**
 * Boshqa sahifaga (admin panel) o'tganda Telegram sozlamalarini hash orqali uzatamiz:
 * telegram-web-app.js ularni o'qib, Telegram ichida ekanini, versiya va fullscreen holatini biladi.
 * initData (shaxsiy ma'lumot) uzatilmaydi.
 */
export function telegramLaunchParams(): string {
  if (!tg || !isInTelegram) return "";
  const p = new URLSearchParams({
    tgWebAppVersion: tg.version ?? "6.0",
    tgWebAppPlatform: tg.platform ?? "unknown",
    tgWebAppThemeParams: JSON.stringify(tg.themeParams ?? {}),
  });
  if (tg.isFullscreen) p.set("tgWebAppFullscreen", "1");
  return p.toString();
}

/**
 * Xodim admin panelga o'tishidan oldin: telefonda fullscreen'dan chiqamiz (Telegram o'zining tepa panelini ko'rsatadi,
 * admin uning ostidan boshlanadi: ✕ / ⋯ tugmalari ustma-ust tushmaydi), kompyuterda esa to'liq ekran saqlanadi.
 * Panel rangini admin sarlavhasiga moslaymiz. Bular shu (Mini App) sahifada aniq ishlaydi va keyingi sahifaga ham saqlanib qoladi.
 */
export async function prepareAdminWindow(): Promise<void> {
  if (!tg || !isInTelegram) return;
  try {
    setOpeningAdmin(true);
    if (isTelegramDesktop()) await fullscreenPending;
    else if (tg.isFullscreen && supports("8.0") && tg.exitFullscreen) {
      const changed = waitFullscreenChange();
      tg.exitFullscreen();
      await changed;
    }
  } catch {
    /* eski Telegram klienti */
  }
}
