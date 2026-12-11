import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogoLoader } from "../components/LogoLoader";
import { api, errMsg } from "../lib/api";
import { parseTtl, saveSession } from "../lib/session";
import { telegramReady } from "../lib/telegram";

export function LoginPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  // Havola bilan kelgan bo'lsa boshidanoq logo: «Qanday kiriladi» oynasi bir lahza ko'rinib ketmasin
  const [busy, setBusy] = useState(() => /[#&]t=/.test(window.location.hash));
  const once = useRef(false);
  const expired = new URLSearchParams(window.location.search).has("expired");

  useEffect(() => {
    if (once.current) return;
    once.current = true;
    const token = new URLSearchParams(window.location.hash.slice(1)).get("t");
    if (!token) return setBusy(false);
    // Telegram skripti ilova parametrlarini manzil satridan (#tgWebApp...) o'qiydi: u yuklangach (ko'pi bilan 4 s)
    // tokenni manzil satridan olib tashlaymiz (tarix, skrinshot). Kirish so'rovi shu orada ketaveradi
    const ready = telegramReady().then(() => history.replaceState(null, "", window.location.pathname));
    Promise.all([api.consumeLink(token), ready])
      .then(([r]) => {
        if (r.user.role !== "TEACHER" && r.user.role !== "ASSISTANT") throw new Error("Ruxsat yo'q");
        saveSession({ token: r.token, user: r.user, expiresAt: Date.now() + parseTtl(r.expiresIn) - 60_000 });
        navigate("/", { replace: true });
      })
      .catch((e) => setError(errMsg(e)))
      .finally(() => setBusy(false));
  }, [navigate]);

  if (busy) return <LogoLoader className="fixed inset-0 bg-page" />;
  return (
    <div className="flex min-h-screen items-center justify-center bg-page p-6">
      <div className="card w-full max-w-md animate-pop-in p-8 text-center shadow-raised">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="mx-auto h-14 w-14" />
        <p className="mt-5 text-[13px] font-semibold text-ink-4">Sherzod Abduxalimov · Ona tili</p>
        <h1 className="mt-1 text-[28px]">Boshqaruv paneli</h1>
        {(error || expired) && (
          <p className="mt-4 rounded-lg border border-red-500/20 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
            {error ?? "Sessiya tugadi. Qayta kiring."}
          </p>
        )}
        <div className="mt-5 space-y-2 text-left text-sm text-ink-2">
          <p className="font-semibold text-ink">Qanday kiriladi:</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>Telegramda botni oching</li>
            <li>
              <code className="rounded bg-brand-soft px-1.5 py-0.5 font-bold text-brand-dark">/admin</code> deb yozing
            </li>
            <li>«Admin panelni ochish» tugmasini bosing</li>
          </ol>
          <p className="pt-2 text-xs text-ink-3">Havola 5 daqiqa amal qiladi va faqat bir marta ishlaydi.</p>
        </div>
      </div>
    </div>
  );
}
