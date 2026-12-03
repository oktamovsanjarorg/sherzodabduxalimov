import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, errMsg } from "../lib/api";
import { parseTtl, saveSession } from "../lib/session";

export function LoginPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const once = useRef(false);
  const expired = new URLSearchParams(window.location.search).has("expired");

  useEffect(() => {
    if (once.current) return;
    once.current = true;
    const token = new URLSearchParams(window.location.hash.slice(1)).get("t");
    if (!token) return;
    // Tokenni manzil satridan darhol olib tashlaymiz (tarix, skrinshot)
    history.replaceState(null, "", window.location.pathname);
    setBusy(true);
    api
      .consumeLink(token)
      .then((r) => {
        if (r.user.role !== "TEACHER" && r.user.role !== "ASSISTANT") throw new Error("Ruxsat yo'q");
        saveSession({ token: r.token, user: r.user, expiresAt: Date.now() + parseTtl(r.expiresIn) - 60_000 });
        navigate("/", { replace: true });
      })
      .catch((e) => setError(errMsg(e)))
      .finally(() => setBusy(false));
  }, [navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-page p-6">
      <div className="card w-full max-w-md animate-pop-in p-8 text-center shadow-raised">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-[20px] bg-navy shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_8px_24px_-8px_rgb(11_59_54/0.6)]">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-10 w-10" />
        </span>
        <p className="mt-5 text-[13px] font-semibold text-ink-4">Sherzod Abduxalimov · Ona tili</p>
        <h1 className="mt-1 text-[28px]">Boshqaruv paneli</h1>
        {busy ? (
          <p className="mt-3 text-sm text-ink-3">Kirilmoqda…</p>
        ) : (
          <>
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
          </>
        )}
      </div>
    </div>
  );
}
