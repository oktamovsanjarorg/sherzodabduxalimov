import { clampPan, zoomAt, type PanZoom } from "@onatili/shared";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

const DOUBLE_TAP_MS = 300;
const TAP_MOVE_PX = 10;
const DOUBLE_TAP_ZOOM = 2.5;

/**
 * Rasmni barmoq bilan kattalashtirish va surish. Mini App'da sahifa masshtabi o'chiq (user-scalable=no),
 * shuning uchun pinch o'zimizda hisoblanadi. Har harakatda React qayta chizilmaydi: transform to'g'ridan-to'g'ri yoziladi.
 */
export function usePanZoom(view: RefObject<HTMLElement>, content: RefObject<HTMLElement>) {
  const state = useRef<PanZoom>({ scale: 1, x: 0, y: 0 });
  const [percent, setPercent] = useState(100);

  const apply = useCallback(
    (next: PanZoom) => {
      const v = view.current;
      const c = content.current;
      if (!v || !c) return;
      // offsetWidth transform'dan oldingi o'lcham
      const t = clampPan(next, { width: c.offsetWidth, height: c.offsetHeight }, { width: v.clientWidth, height: v.clientHeight });
      state.current = t;
      c.style.transform = `translate(${t.x}px, ${t.y}px) scale(${t.scale})`;
      setPercent(Math.round(t.scale * 100));
    },
    [view, content],
  );

  /** Tugmalar: ekran o'rtasiga nisbatan */
  const zoomBy = (k: number) => {
    const v = view.current;
    if (v) apply(zoomAt(state.current, state.current.scale * k, v.clientWidth / 2, v.clientHeight / 2));
  };

  useEffect(() => {
    const v = view.current;
    const c = content.current;
    if (!v || !c) return;
    const fingers = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let multi = false;
    let lastTap = { at: 0, x: 0, y: 0 };
    const local = (e: { clientX: number; clientY: number }) => {
      const r = v.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    /** Barmoqlar o'rtasi va orasidagi masofa (bitta barmoqda 0) */
    const grip = () => {
      const [a, b] = [...fingers.values()];
      return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) } : { ...a, d: 0 };
    };
    const down = (e: PointerEvent) => {
      if (fingers.size >= 2) return;
      if (!fingers.size) {
        moved = 0;
        multi = false;
      }
      v.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, local(e));
      if (fingers.size === 2) multi = true;
    };
    const move = (e: PointerEvent) => {
      if (!fingers.has(e.pointerId)) return;
      const from = grip();
      fingers.set(e.pointerId, local(e));
      const to = grip();
      moved += Math.hypot(to.x - from.x, to.y - from.y);
      const s = state.current;
      const panned = { ...s, x: s.x + to.x - from.x, y: s.y + to.y - from.y };
      apply(from.d && to.d ? zoomAt(panned, (s.scale * to.d) / from.d, to.x, to.y) : panned);
    };
    const up = (e: PointerEvent) => {
      if (!fingers.delete(e.pointerId) || fingers.size || multi || moved > TAP_MOVE_PX || e.type === "pointercancel") return;
      const p = local(e);
      const double = e.timeStamp - lastTap.at < DOUBLE_TAP_MS && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 40;
      lastTap = { at: double ? 0 : e.timeStamp, ...p };
      if (double) apply(zoomAt(state.current, state.current.scale > 1.05 ? 1 : DOUBLE_TAP_ZOOM, p.x, p.y));
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e);
      apply(zoomAt(state.current, state.current.scale * Math.exp(-e.deltaY / 400), p.x, p.y));
    };
    const ro = new ResizeObserver(() => apply(state.current));
    ro.observe(v);
    ro.observe(c);
    v.addEventListener("pointerdown", down);
    v.addEventListener("pointermove", move);
    v.addEventListener("pointerup", up);
    v.addEventListener("pointercancel", up);
    v.addEventListener("wheel", wheel, { passive: false });
    return () => {
      ro.disconnect();
      v.removeEventListener("pointerdown", down);
      v.removeEventListener("pointermove", move);
      v.removeEventListener("pointerup", up);
      v.removeEventListener("pointercancel", up);
      v.removeEventListener("wheel", wheel);
    };
  }, [apply, view, content]);

  return { percent, zoomBy };
}
