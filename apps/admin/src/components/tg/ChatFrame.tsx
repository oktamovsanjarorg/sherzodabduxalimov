import { cx } from "@onatili/ui";
import { ChevronLeft } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { useNavigate } from "react-router-dom";
import { FOCUS } from "../PanelUi";

/** Oxiriga shuncha px qolgan boʻlsa ham «oxirida turibdi» hisoblanadi */
const NEAR = 80;
/** Koʻrinadigan qism shunchaga qisqarsa, klaviatura ochiq: pastki chiziq uchun joy kerak emas */
const KEYBOARD = 120;

/**
 * Telefonda suhbat butun ekranni egallaydi: balandligi koʻrinadigan maydonga teng, shuning uchun klaviatura ochilganda
 * yozish joyi uning ustida qoladi (iPhone'da 100dvh klaviaturani hisobga olmaydi).
 * Samsung'da Telegram sahifani koʻrinadigan joydan baland ochsa, farqi (--tabbar-hidden) ham pastdan qoʻshiladi.
 */
function useViewport(box: RefObject<HTMLElement>) {
  useLayoutEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const sync = () => {
      const s = box.current?.style;
      s?.setProperty("--vv-top", `${Math.max(0, vv.offsetTop)}px`);
      s?.setProperty("--vv-h", `${vv.height}px`);
      s?.setProperty("--foot", document.documentElement.clientHeight - vv.height > KEYBOARD ? "0px" : "calc(var(--safe-bottom) + var(--tabbar-hidden))");
    };
    sync();
    vv.addEventListener("resize", sync);
    vv.addEventListener("scroll", sync);
    return () => {
      vv.removeEventListener("resize", sync);
      vv.removeEventListener("scroll", sync);
    };
  }, [box]);
}

/**
 * Oxirida turgan odam oxirgi xabarni koʻrib tursin: yangi xabar, kech kelgan rasm, klaviatura va uzaygan yozish joyi
 * roʻyxatni yana oxiriga suradi. Yuqorida eskisini oʻqiyotgan odam joyidan qoʻzgʻatilmaydi. `sent`: oʻzi yuborsa, doim oxiriga.
 */
function useStick(sent: number) {
  const box = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const follow = useCallback(() => {
    const el = box.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, []);
  useLayoutEffect(() => {
    pinned.current = true;
    follow();
  }, [sent, follow]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let height = el.clientHeight;
    const onScroll = () => {
      // Balandlik hozirgina oʻzgardi (klaviatura): bu surilish odamniki emas
      if (el.clientHeight !== height) return;
      pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR;
    };
    const sizes = new ResizeObserver(() => {
      height = el.clientHeight;
      follow();
    });
    sizes.observe(el);
    if (el.firstElementChild) sizes.observe(el.firstElementChild);
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      sizes.disconnect();
      el.removeEventListener("scroll", onScroll);
    };
  }, [follow]);
  return box;
}

/** Oldingi sahifaga; toʻgʻridan-toʻgʻri havola bilan kirilgan boʻlsa `fallback`ga */
export function useBack(fallback: string) {
  const navigate = useNavigate();
  return () => ((window.history.state as { idx?: number } | null)?.idx ? navigate(-1) : navigate(fallback, { replace: true }));
}

/**
 * Yozishma oynasi: odam bilan suhbat ham, «Eʼlonlar» kanali ham shu. Telefonda butun ekran (menyular ustida),
 * oʻrtacha ekranda roʻyxat oʻrnida, keng ekranda roʻyxatning oʻng tomonida.
 */
export function ChatFrame({
  avatar,
  title,
  sub,
  onTitle,
  actions,
  top,
  back,
  sent = 0,
  footer,
  children,
}: {
  avatar?: ReactNode;
  title: string;
  sub?: string;
  /** Ism bosilsa (Telegram kabi odam sahifasi) */
  onTitle?: () => void;
  actions?: ReactNode;
  /** Sarlavha ostidagi qator */
  top?: ReactNode;
  back: string;
  /** Oʻzi yuborgan xabarlar hisobi: oʻzgarsa oxiriga suriladi */
  sent?: number;
  footer: ReactNode;
  children: ReactNode;
}) {
  const page = useRef<HTMLElement>(null);
  const goBack = useBack(back);
  const log = useStick(sent);
  useViewport(page);
  return (
    <section
      ref={page}
      data-testid="chat-frame"
      aria-label={title}
      className="flex flex-col bg-ds-paper font-ds text-ds-base text-ds-ink max-md:fixed max-md:inset-x-0 max-md:top-[var(--vv-top,0px)] max-md:z-[35] max-md:h-[var(--vv-h,100dvh)] max-md:pt-[var(--safe-top)] md:absolute md:inset-0"
    >
      <header className="flex min-h-[58px] flex-none items-center gap-2.5 border-b border-ds-line pl-1 pr-2 lg:pl-4">
        <button
          type="button"
          onClick={goBack}
          aria-label="Orqaga"
          className={cx("grid size-11 flex-none place-items-center text-ds-brand-ink lg:hidden", FOCUS)}
        >
          <ChevronLeft size={26} aria-hidden="true" />
        </button>
        <div className="relative flex min-w-0 flex-1 items-center gap-2.5">
          {avatar}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[16px] font-[600] leading-[1.3]">{title}</h1>
            <p className="truncate text-[13px] leading-[1.35] text-ds-ink2">{sub || "\u00a0"}</p>
          </div>
          {onTitle && <button type="button" aria-label={`${title}: sahifasi`} onClick={onTitle} className={cx("absolute inset-0 rounded-ds-ctl", FOCUS)} />}
        </div>
        {actions}
      </header>
      {top}
      <div ref={log} data-testid="chat-log" className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-ds-ground">
        <div className="flex min-h-full flex-col justify-end gap-1.5 p-3">{children}</div>
      </div>
      <footer className="flex-none bg-ds-paper px-2.5 pb-[calc(10px+var(--foot,0px))] pt-2 md:pb-2.5">{footer}</footer>
    </section>
  );
}
