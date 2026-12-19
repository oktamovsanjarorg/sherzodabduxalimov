import { Button, Card, Note } from "@onatili/ui";
import { Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogoLoader } from "@onatili/ui/loader";
import { api, errMsg } from "../lib/api";
import { parseTtl, saveSession } from "../lib/session";
import { telegramReady } from "../lib/telegram";

const BOT_URL = `https://t.me/${import.meta.env.VITE_BOT_USERNAME ?? "sherzodabduxalimovbot"}`;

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
        if (r.user.role !== "TEACHER" && r.user.role !== "ASSISTANT") throw new Error("Ruxsat yoʻq");
        saveSession({ token: r.token, user: r.user, expiresAt: Date.now() + parseTtl(r.expiresIn) - 60_000 });
        navigate("/", { replace: true });
      })
      .catch((e) => setError(errMsg(e)))
      .finally(() => setBusy(false));
  }, [navigate]);

  if (busy) return <LogoLoader screen />;
  return (
    <div className="grid min-h-screen place-items-center bg-ds-ground p-4 font-ds text-ds-base text-ds-ink">
      <Card className="w-full max-w-[440px] !p-6 md:!p-8">
        <div className="flex flex-col items-start gap-4">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-11" />
          <h1 className="font-ds-serif text-ds-h1 font-semibold">Ona tili paneli</h1>
          {(error || expired) && (
            <Note tone="bad" className="w-full">
              {error ?? "Sessiya tugadi. Qayta kiring."}
            </Note>
          )}
          <p className="text-ds-ink2">
            Kirish uchun Telegramʼdagi botga <b>/admin</b> deb yozing. Bot bir martalik havola yuboradi, u 5 daqiqa amal qiladi.
          </p>
          <Button full href={BOT_URL} target="_blank" rel="noopener noreferrer">
            <Send size={18} aria-hidden="true" />
            Botni ochish
          </Button>
          <Note tone="ok" className="w-full">
            Telefonda: bot menyusidagi «Panel» tugmasi panelni Telegram ichida ochadi, havola kerak emas.
          </Note>
          <p className="text-ds-xs text-ds-ink2">Bu kompyuter umumiy boʻlsa, ish tugagach «Chiqish»ni bosing. Sessiya brauzer yopilganda tugaydi.</p>
        </div>
      </Card>
    </div>
  );
}
