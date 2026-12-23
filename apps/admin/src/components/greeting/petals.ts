import { useEffect, useRef } from "react";

const COLORS = ["#e9cf96", "#f6e7bf", "#d3a94a", "#c8232c", "#8fb79d"];
/** Avval «5» baho chiziladi, keyin sochiladi */
const START_MS = 2100;

function fall(c: HTMLCanvasElement) {
  const x = c.getContext("2d");
  if (!x) return () => undefined;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  const [w, h] = [window.innerWidth, window.innerHeight];
  c.width = w * scale;
  c.height = h * scale;
  x.scale(scale, scale);
  const ps = Array.from({ length: 130 }, (_, i) => ({
    x: Math.random() * w,
    y: -20 - Math.random() * h * 0.7,
    v: 1.4 + Math.random() * 2,
    r: 4 + Math.random() * 6,
    a: Math.random() * 6,
    spin: 0.02 + Math.random() * 0.06,
    color: COLORS[i % COLORS.length],
  }));
  let raf = 0;
  const frame = () => {
    x.clearRect(0, 0, w, h);
    for (const p of ps) {
      p.y += p.v;
      p.a += p.spin;
      p.x += Math.sin(p.a) * 0.8;
      x.save();
      x.translate(p.x, p.y);
      x.rotate(p.a);
      x.scale(1, Math.cos(p.a * 2));
      x.fillStyle = p.color;
      x.beginPath();
      x.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, 7);
      x.fill();
      x.restore();
    }
    if (ps.some((p) => p.y < h + 20)) raf = requestAnimationFrame(frame);
  };
  frame();
  return () => {
    cancelAnimationFrame(raf);
    x.clearRect(0, 0, w, h);
  };
}

/** Oxirgi betda bir marta gulbarg yogʻadi. «Harakatni kamaytirish» yoqilgan boʻlsa — yoʻq */
export function usePetals(on: boolean) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!on || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let stop: (() => void) | undefined;
    const t = setTimeout(() => {
      if (ref.current) stop = fall(ref.current);
    }, START_MS);
    return () => {
      clearTimeout(t);
      stop?.();
    };
  }, [on]);
  return ref;
}
