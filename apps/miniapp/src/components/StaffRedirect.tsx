import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { prepareAdminWindow, telegramLaunchParams } from "../lib/telegram";
import { LogoLoader } from "@onatili/ui/loader";

/** Kirish javobida kelgan admin havolasi. Bir martalik: ishlatilgach yoki eskirgach yangisi so'raladi */
let kept: { url: string; at: number } | null = null;
const FRESH_MS = 60_000;

export function keepAdminLink(url: string | undefined) {
  kept = url ? { url, at: Date.now() } : null;
}

async function takeAdminLink(): Promise<{ url: string }> {
  const ready = kept;
  kept = null;
  return ready && Date.now() - ready.at < FRESH_MS ? { url: ready.url } : api.adminLink();
}

/**
 * Telegram Desktop (7.x) Mini App boshqa domenga o'tsa, o'sha sahifaning buyruqlarini rad etadi ("bad webapp origin"):
 * kattalashtirish, F11, «Orqaga», rang ishlamaydi. Shu sabab Telegram ichida admin Mini App bilan bir domenda
 * (app.../admin) ochiladi; brauzerdagi /admin havolasi avvalgidek admin domenida. Lokal dev'da ilovalar alohida portda
 */
export const sameOriginAdmin = (url: string, origin = window.location.origin) => {
  if (!import.meta.env.PROD) return url;
  const u = new URL(url);
  return `${origin}${u.pathname}${u.search}${u.hash}`;
};

/** Admin sahifasi shu vaqtda javob bermasa, o'tish to'xtatiladi */
const NAVIGATE_MS = 8_000;

/** Xodim: bir martalik havola olib, admin panelni shu oynaning o'zida ochadi */
export function StaffRedirect() {
  const link = useQuery({ queryKey: ["admin-link"], queryFn: takeAdminLink, staleTime: Infinity, gcTime: 0, retry: 1 });
  // Havola olinayotganda oynani tayyorlaymiz (fullscreen'dan chiqish, ranglar): ikkalasi tugagach o'tamiz
  const [windowReady, setWindowReady] = useState(false);
  const [stuck, setStuck] = useState(false);
  const retried = useRef(false);
  const { refetch } = link;
  useEffect(() => {
    void prepareAdminWindow().then(() => setWindowReady(true));
  }, []);
  const url = link.data?.url;
  useEffect(() => {
    if (!url || !windowReady) return;
    const extra = telegramLaunchParams();
    const target = sameOriginAdmin(url);
    window.location.replace(extra ? `${target}&${extra}` : target);
    // WebKit (iPhone, Linux Telegram) o'tish boshlangach ekranni muzlatadi: server javobi kechiksa logo qotib qoladi va
    // hech narsa chizilmaydi. window.stop() ekranni jonlantiradi: bir marta o'zimiz qayta urinamiz, keyin tugma chiqadi
    const timer = setTimeout(() => {
      window.stop();
      if (retried.current) return setStuck(true);
      retried.current = true;
      void refetch();
    }, NAVIGATE_MS);
    return () => clearTimeout(timer);
  }, [url, windowReady, refetch]);

  // Admin panelning yuklanish ekrani bilan bir xil (yorug' fon, logo): o'tish paytida ekran "sakramaydi"
  if (!stuck && !link.isError) return <LogoLoader screen />;
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-4 bg-[#e1eae3] p-6 text-center text-[#14302a]">
      <p className="text-lg font-extrabold">Admin panelni ochib boʻlmadi</p>
      <p className="text-sm opacity-70">{link.error?.message ?? "Internet sekin yoki uzilgan"}. Botga /admin deb yozib ham kirishingiz mumkin.</p>
      <button
        className="rounded-xl bg-[#0d4a42] px-5 py-3 font-bold text-white disabled:opacity-60"
        disabled={link.isFetching}
        onClick={() => {
          setStuck(false);
          void refetch();
        }}
      >
        Qayta urinish
      </button>
    </div>
  );
}
