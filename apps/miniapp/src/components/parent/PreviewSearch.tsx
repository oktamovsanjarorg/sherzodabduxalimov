import type { ChildView } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";

/** Xodim uchun: istalgan o'quvchini tanlab, uning ota-onasi ko'radigan panelni ochish */
export function PreviewSearch({ onPick }: { onPick: (c: ChildView) => void }) {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);
  const found = useQuery({ queryKey: ["children-preview", q], queryFn: () => api.childrenPreview(q), enabled: q.length >= 2 });
  return (
    <div className="mb-4">
      <label className="flex items-center gap-2 rounded-2xl bg-section px-3 shadow-sm">
        <Search size={18} className="shrink-0 text-hint" />
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="O'quvchini tanlang: ism yoki telefon"
          aria-label="O'quvchini qidirish"
          className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-hint"
        />
      </label>
      <p className="mt-1.5 px-1 text-xs text-hint">Faqat xodimga ko'rinadi: tanlangan o'quvchining ota-onasi nimani ko'rishini ochadi.</p>
      {q.length >= 2 && found.isError && <p className="mt-2 px-1 text-sm text-danger">{found.error.message}</p>}
      {q.length >= 2 && found.data && (
        <ul className="card mt-2 divide-y divide-hint/10 p-0">
          {found.data.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className="tap w-full px-4 py-3 text-left"
                onClick={() => {
                  onPick(c);
                  setText("");
                  setQ("");
                }}
              >
                <span className="block text-sm font-semibold">{c.name}</span>
                <span className="block text-xs text-hint">{c.groupName ?? "Guruhsiz"}</span>
              </button>
            </li>
          ))}
          {!found.data.length && <li className="px-4 py-3 text-sm text-hint">O'quvchi topilmadi</li>}
        </ul>
      )}
    </div>
  );
}
