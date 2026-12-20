import { CAPTURE_HINTS, isLevel, type Tilt } from "@onatili/shared";
import { Check, Flashlight, FlashlightOff, Loader2, RotateCcw, X } from "lucide-react";
import { useEffect, useState, type CSSProperties, type MutableRefObject } from "react";
import { docFrame, useDocCamera } from "./useDocCamera";

interface Shot {
  file: File;
  url: string;
}

/** Ramkaning burchaklari (L shakl), ichida yo'naltiruvchi chiziqlar va o'rtada qiyalik pufakchasi */
function Overlay({ ok, tilt }: { ok: boolean; tilt: Tilt | null }) {
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  const f = docFrame(size.w, size.h);
  const color = ok ? "#22c55e" : "#ffffff";
  const L = 28;
  const corners = [
    [f.x, f.y, 1, 1],
    [f.x + f.w, f.y, -1, 1],
    [f.x, f.y + f.h, 1, -1],
    [f.x + f.w, f.y + f.h, -1, -1],
  ];
  const cx = f.x + f.w / 2;
  const cy = f.y + f.h / 2;
  const clamp = (n: number) => Math.max(-20, Math.min(20, n));
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${size.w} ${size.h}`}>
      <path fillRule="evenodd" fill="rgba(0,0,0,0.55)" d={`M0 0H${size.w}V${size.h}H0Z M${f.x} ${f.y}h${f.w}v${f.h}h${-f.w}Z`} />
      {[1, 2].map((k) => (
        <g key={k} stroke="rgba(255,255,255,0.35)" strokeWidth="1">
          <line x1={f.x + (f.w * k) / 3} y1={f.y} x2={f.x + (f.w * k) / 3} y2={f.y + f.h} />
          <line x1={f.x} y1={f.y + (f.h * k) / 3} x2={f.x + f.w} y2={f.y + (f.h * k) / 3} />
        </g>
      ))}
      {corners.map(([x, y, dx, dy], i) => (
        <path key={i} d={`M${x} ${y + dy * L}V${y}H${x + dx * L}`} stroke={color} strokeWidth="5" fill="none" strokeLinecap="round" />
      ))}
      {tilt && (
        <g>
          <circle cx={cx} cy={cy} r="22" stroke="rgba(255,255,255,0.8)" strokeWidth="2" fill="none" />
          <circle cx={cx + clamp(tilt.gamma)} cy={cy + clamp(tilt.beta)} r="8" fill={isLevel(tilt) ? "#22c55e" : "#f59e0b"} />
        </g>
      )}
    </svg>
  );
}

/** Olingan suratni ko'rib chiqish: tiniqmi, varoq to'liqmi */
function Review({ shot, onRetake, onAccept }: { shot: Shot; onRetake: () => void; onAccept: () => void }) {
  return (
    <div className="absolute inset-0 z-10 flex flex-col bg-black">
      <p className="px-4 pb-2 pt-[calc(var(--cam-top)+16px)] text-center text-sm font-semibold text-white">Matn tiniq va varoq toʻliq koʻrinyaptimi?</p>
      <img src={shot.url} alt="Olingan surat" className="min-h-0 flex-1 object-contain" />
      <div className="grid grid-cols-2 gap-3 p-4 pb-[calc(var(--cam-bottom)+16px)]">
        <button className="tap flex items-center justify-center gap-2 rounded-2xl bg-white/15 py-4 font-bold text-white" onClick={onRetake}>
          <RotateCcw size={18} /> Qayta olish
        </button>
        <button className="tap flex items-center justify-center gap-2 rounded-2xl bg-[#22c55e] py-4 font-bold text-black" onClick={onAccept}>
          <Check size={18} /> Qabul qilish
        </button>
      </div>
    </div>
  );
}

export interface DocCameraProps {
  /** Ko'pi bilan nechta surat: yetganda o'zi yopiladi */
  max: number;
  /** Yopilganda qabul qilingan suratlar (bo'sh bo'lishi mumkin) */
  onClose: (files: File[]) => void;
  /** Tizim paneli va Telegram tugmalari egallagan joy (CSS qiymati): har ilovada o'zgaruvchi nomi boshqa */
  safe?: { top: string; bottom: string };
  /** Tashqaridan yopish (Telegram «Orqaga» tugmasi): har chizishda hozirgi suratlar bilan yangilanadi */
  closeRef?: MutableRefObject<(() => void) | null>;
  /** Suratga olish bosilganda va surat qabul qilinganda (Mini App: tebranish) */
  onShoot?: () => void;
  onAccept?: () => void;
}

/**
 * Ilova ichidagi hujjat kamerasi: A4 ramka, yorug'lik va qiyalik maslahati, har suratni ko'rib chiqish.
 * Android'da galereyaga o'tib-qaytmasdan bir necha varoqni ketma-ket olish mumkin. Yopilganda qabul qilinganlar qaytadi.
 */
export function DocCamera({ max, onClose, safe, closeRef, onShoot, onAccept }: DocCameraProps) {
  const cam = useDocCamera();
  const [shots, setShots] = useState<Shot[]>([]);
  const [pending, setPending] = useState<Shot | null>(null);
  const [busy, setBusy] = useState(false);
  const finish = (list = shots) => onClose(list.map((s) => s.file));
  if (closeRef) closeRef.current = () => finish();

  const shoot = async () => {
    onShoot?.();
    setBusy(true);
    const blob = await cam.capture();
    setBusy(false);
    if (!blob) return;
    const file = new File([blob], `varoq-${Date.now()}.jpg`, { type: "image/jpeg" });
    setPending({ file, url: URL.createObjectURL(blob) });
  };
  const accept = () => {
    if (!pending) return;
    const list = [...shots, pending];
    setShots(list);
    setPending(null);
    onAccept?.();
    if (list.length >= max) finish(list);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black" style={{ "--cam-top": safe?.top ?? "0px", "--cam-bottom": safe?.bottom ?? "0px" } as CSSProperties}>
      <video ref={cam.videoRef} playsInline muted className="absolute inset-0 h-full w-full object-cover" />
      {cam.phase === "live" && <Overlay ok={cam.advice === "ok"} tilt={cam.tilt} />}
      <div className="absolute inset-x-0 top-0 flex items-center gap-3 px-4 pt-[calc(var(--cam-top)+12px)]">
        <button aria-label="Yopish" className="tap flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white" onClick={() => finish()}>
          <X size={20} />
        </button>
        {cam.phase === "live" && (
          <p
            className={`flex-1 rounded-full px-3 py-2 text-center text-xs font-semibold ${cam.advice === "ok" ? "bg-[#22c55e] text-black" : "bg-black/60 text-white"}`}
          >
            {cam.advice === "ok" ? "Varoqni ramkaga toʻliq joylang va suratga oling" : CAPTURE_HINTS[cam.advice]}
          </p>
        )}
      </div>
      {cam.phase === "starting" && <Loader2 size={36} className="absolute left-1/2 top-1/2 -ml-[18px] -mt-[18px] animate-spin text-white" />}
      {cam.phase === "error" && (
        <p className="absolute inset-x-6 top-1/3 rounded-2xl bg-white/10 p-4 text-center text-sm text-white">
          Kamerani ochib boʻlmadi. Telegramʼga kamera ruxsatini bering (telefon sozlamalari → Ilovalar → Telegram → Ruxsatlar) yoki yopib, «Galereya» orqali
          yuklang.
        </p>
      )}
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between px-6 pb-[calc(var(--cam-bottom)+24px)]">
        <button
          className="tap h-12 min-w-[84px] rounded-full bg-white/15 px-3 text-sm font-bold text-white disabled:opacity-0"
          disabled={!shots.length}
          onClick={() => finish()}
        >
          Tayyor ({shots.length})
        </button>
        <button
          aria-label="Suratga olish"
          disabled={cam.phase !== "live" || busy}
          onClick={shoot}
          className="tap h-[72px] w-[72px] rounded-full border-4 border-white bg-white/30 disabled:opacity-40"
        />
        <button
          aria-label="Chiroq"
          className="tap flex h-12 w-[84px] items-center justify-center text-white disabled:opacity-0"
          disabled={cam.torch === null}
          onClick={cam.toggleTorch}
        >
          {cam.torch ? <Flashlight size={24} /> : <FlashlightOff size={24} />}
        </button>
      </div>
      {pending && (
        <Review
          shot={pending}
          onRetake={() => {
            URL.revokeObjectURL(pending.url);
            setPending(null);
          }}
          onAccept={accept}
        />
      )}
    </div>
  );
}
