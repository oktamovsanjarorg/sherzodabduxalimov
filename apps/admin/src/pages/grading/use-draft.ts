import { useCallback, useEffect, useRef, useState } from "react";
import type { GradeDraft } from "./item";

const PREFIX = "onatili-grade-draft:";
const MAX_AGE = 7 * 86_400_000;

function read(key: string): GradeDraft | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const v = JSON.parse(raw) as { at: number; draft: GradeDraft };
    return Date.now() - v.at < MAX_AGE ? v.draft : null;
  } catch {
    return null;
  }
}

/** Eskirgan qoralamalarni tozalaydi (har ochilishda bir marta) */
function sweep() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (!k?.startsWith(PREFIX)) continue;
      const at = (JSON.parse(localStorage.getItem(k) ?? "{}") as { at?: number }).at ?? 0;
      if (Date.now() - at > MAX_AGE) localStorage.removeItem(k);
    }
  } catch {
    // Xotira yopiq (maxfiy rejim): qoralama saqlanmaydi, baholash ishlayveradi
  }
}

/**
 * Baholash formasi qoralamasi (T-07): har oʻzgarishda shu qurilmada saqlanadi, sahifa yangilansa yoki yopilsa joyida qoladi.
 * Baho saqlangach `clear()`. `restored`: qoralama topilib tiklandi.
 */
export function useDraft(key: string, initial: GradeDraft) {
  const [saved] = useState(() => read(key));
  const [draft, setDraft] = useState<GradeDraft>(saved ?? initial);
  const base = useRef(JSON.stringify(initial));
  const dead = useRef(false);
  useEffect(sweep, []);
  useEffect(() => {
    if (dead.current) return;
    const t = setTimeout(() => {
      try {
        // Hech narsa oʻzgarmagan boʻlsa saqlanmaydi: qoralama «boʻsh» yig'ilmasin
        if (JSON.stringify(draft) === base.current) localStorage.removeItem(PREFIX + key);
        else localStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), draft }));
      } catch {
        // xotira toʻla yoki yopiq
      }
    }, 250);
    return () => clearTimeout(t);
  }, [draft, key]);
  const clear = useCallback(() => {
    dead.current = true;
    try {
      localStorage.removeItem(PREFIX + key);
    } catch {
      // ahamiyatsiz
    }
  }, [key]);
  return { draft, setDraft, clear, restored: saved !== null };
}
