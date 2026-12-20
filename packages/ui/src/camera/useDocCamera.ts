import { captureAdvice, guideFrame, meanBrightness, screenRectToVideo, toGray, type Rect, type Tilt } from "@onatili/shared";
import { useCallback, useEffect, useRef, useState } from "react";

type Phase = "starting" | "live" | "error";

interface OrientationCtor {
  requestPermission?: () => Promise<"granted" | "denied">;
}

/**
 * iPhone'da qiyalik sensori ruxsat so'raydi va faqat bosish (gesture) ichida: kamera tugmasi bosilganda chaqiriladi.
 * Rad etilsa ham kamera ishlaydi, faqat qiyalik maslahati chiqmaydi.
 */
export function requestTiltPermission() {
  const c = (window as { DeviceOrientationEvent?: OrientationCtor }).DeviceOrientationEvent;
  c?.requestPermission?.().catch(() => {});
}

/** Telegram to'liq ekranida tepadagi tugmalar egallagan joy (px) */
function safeTop(): number {
  const st = getComputedStyle(document.documentElement);
  return ["--tg-safe-area-inset-top", "--tg-content-safe-area-inset-top"].reduce((n, k) => n + (parseFloat(st.getPropertyValue(k)) || 0), 0);
}

/** Ekrandagi A4 ramka: tepada Telegram tugmalari va maslahat uchun, pastda tugmalar uchun joy qoladi */
export function docFrame(w: number, h: number): Rect {
  return guideFrame(w, h, 150, safeTop() + 70);
}

/** Ekrandagi ramkaning video piksellaridagi joyi */
function cropRect(video: HTMLVideoElement): Rect | null {
  const { clientWidth: sw, clientHeight: sh, videoWidth: vw, videoHeight: vh } = video;
  if (!vw || !vh || !sw || !sh) return null;
  return screenRectToVideo(docFrame(sw, sh), sw, sh, vw, vh);
}

function useTilt(active: boolean): Tilt | null {
  const [tilt, setTilt] = useState<Tilt | null>(null);
  useEffect(() => {
    if (!active) return;
    const on = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      setTilt({ beta: Math.round(e.beta), gamma: Math.round(e.gamma) });
    };
    window.addEventListener("deviceorientation", on);
    return () => window.removeEventListener("deviceorientation", on);
  }, [active]);
  return tilt;
}

/** Yorug'likni har 0.5 s da ramka ichidagi kichik namunadan o'lchaydi */
function useBrightness(video: React.RefObject<HTMLVideoElement>, live: boolean): number | null {
  const [value, setValue] = useState<number | null>(null);
  useEffect(() => {
    if (!live) return;
    const c = document.createElement("canvas");
    c.width = 48;
    c.height = 68;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    const t = window.setInterval(() => {
      const v = video.current;
      const r = v && cropRect(v);
      if (!v || !r || !ctx) return;
      ctx.drawImage(v, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
      setValue(meanBrightness(toGray(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height)));
    }, 500);
    return () => window.clearInterval(t);
  }, [video, live]);
  return value;
}

/** Orqa kamera oqimi, chiroq, yorug'lik/qiyalik maslahati va ramka bo'yicha kesilgan surat */
export function useDocCamera() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const [phase, setPhase] = useState<Phase>("starting");
  const [torch, setTorch] = useState<boolean | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    navigator.mediaDevices
      ?.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 2560 }, height: { ideal: 1440 } } })
      .then(async (s) => {
        stream = s;
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        const track = s.getVideoTracks()[0];
        trackRef.current = track;
        const caps = track.getCapabilities?.() as { torch?: boolean } | undefined;
        if (caps?.torch) setTorch(false);
        const v = videoRef.current;
        if (!v) return;
        v.srcObject = s;
        await v.play().catch(() => {});
        setPhase("live");
      })
      .catch(() => !cancelled && setPhase("error"));
    if (!navigator.mediaDevices?.getUserMedia) setPhase("error");
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const tilt = useTilt(phase === "live");
  const brightness = useBrightness(videoRef, phase === "live");

  const toggleTorch = useCallback(() => {
    const on = !torch;
    trackRef.current
      ?.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] })
      .then(() => setTorch(on))
      .catch(() => setTorch(null));
  }, [torch]);

  /** Ramka (+ozgina zaxira) bo'yicha to'liq o'lchamdagi surat */
  const capture = useCallback(async (): Promise<Blob | null> => {
    const v = videoRef.current;
    const r = v && cropRect(v);
    if (!v || !r) return null;
    const c = document.createElement("canvas");
    c.width = r.w;
    c.height = r.h;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(v, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    return new Promise((res) => c.toBlob(res, "image/jpeg", 0.92));
  }, []);

  return { videoRef, phase, tilt, advice: captureAdvice(brightness, tilt), torch, toggleTorch, capture };
}
