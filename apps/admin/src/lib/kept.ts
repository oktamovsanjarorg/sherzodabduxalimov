import { useCallback, useState } from "react";
import { loadSession } from "./session";

const box = new Map<string, unknown>();

/**
 * useState kabi, lekin boshqa sahifaga oʻtib qaytganda qiymat turadi (sahifa yopilguncha).
 * Har kirgan odamniki alohida: umumiy kompyuterda birovning yozgani boshqasiga chiqmaydi.
 */
export function useKept<T>(key: string, initial: T): [T, (next: (prev: T) => T) => void] {
  const [id] = useState(() => `${loadSession()?.user.id ?? ""}:${key}`);
  const [value, setValue] = useState<T>(() => (box.has(id) ? (box.get(id) as T) : initial));
  const set = useCallback(
    (next: (prev: T) => T) => {
      // Hisob render tashqarisida: bir bosishda ketma-ket ikki oʻzgarish ham bir-birini koʻradi
      const v = next(box.has(id) ? (box.get(id) as T) : initial);
      box.set(id, v);
      setValue(v);
    },
    [id, initial],
  );
  return [value, set];
}
