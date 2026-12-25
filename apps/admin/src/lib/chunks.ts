import { useEffect, useState } from "react";

/** Uzun roʻyxat boʻlaklab chiqadi: telefonda yuzlab qator birdaniga chizilib qotmasin. `resetKey` oʻzgarsa boshidan */
export function useChunks<T>(items: T[], size: number, resetKey: string) {
  const [n, setN] = useState(size);
  useEffect(() => {
    setN(size);
  }, [resetKey, size]);
  return { shown: items.slice(0, n), left: Math.max(0, items.length - n), more: () => setN((x) => x + size) };
}
