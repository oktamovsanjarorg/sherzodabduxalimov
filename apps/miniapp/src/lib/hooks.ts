import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { isInTelegram, tg } from "./telegram";

/** Ochiq ekranlar ketma-ketligi: "orqaga" faqat eng ustidagisiga tegishli (sahifa ustida varoq ochiq bo'lsa — varoq yopiladi) */
const backStack: symbol[] = [];

/** Ichki sahifalarda Telegram'ning "orqaga" tugmasini ko'rsatadi. `enabled: false` — sahifa tab sifatida ochilgan, tugma kerak emas */
export function useBackButton(onBack?: () => void, enabled = true) {
  const navigate = useNavigate();
  const cb = useRef(onBack);
  cb.current = onBack;

  useEffect(() => {
    const back = tg?.BackButton;
    if (!back || !isInTelegram || !enabled) return;
    const me = Symbol("back");
    backStack.push(me);
    const handler = () => {
      if (backStack.at(-1) !== me) return;
      if (cb.current) cb.current();
      else navigate(-1);
    };
    back.show();
    back.onClick(handler);
    return () => {
      back.offClick(handler);
      backStack.splice(backStack.indexOf(me), 1);
      if (!backStack.length) back.hide();
    };
  }, [navigate, enabled]);
}

/** Taymer: server vaqtiga nisbatan qolgan soniyalar (klient soati noto'g'ri bo'lsa ham to'g'ri ishlaydi) */
export function useCountdown(deadlineAt: string | null, serverNow: string | undefined, onExpire: () => void) {
  const offset = useRef(0);
  const expired = useRef(false);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  useEffect(() => {
    if (serverNow) offset.current = new Date(serverNow).getTime() - Date.now();
  }, [serverNow]);

  const calc = () => (deadlineAt ? Math.max(0, Math.round((new Date(deadlineAt).getTime() - (Date.now() + offset.current)) / 1000)) : null);

  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!deadlineAt) return;
    expired.current = false;
    const tick = () => {
      const left = calc();
      if (ref.current && left !== null) {
        ref.current.textContent = formatClock(left);
        ref.current.dataset.low = String(left <= 60);
      }
      if (left === 0 && !expired.current) {
        expired.current = true;
        onExpireRef.current();
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deadlineAt]);

  return ref; // har soniyada butun sahifani qayta chizmaslik uchun matn to'g'ridan-to'g'ri yangilanadi
}

export function formatClock(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export { formatDuration } from "@onatili/shared";

/** 2026-11-04T... -> 04.11.2026 (uz-UZ locale ba'zi qurilmalarda ISO ko'rinishda chiqadi) */
export function formatDate(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
}
