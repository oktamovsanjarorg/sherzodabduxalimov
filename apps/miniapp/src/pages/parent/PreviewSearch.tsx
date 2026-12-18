import type { ChildView } from "@onatili/shared";
import { Card, List, Row, Search } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";

/** Xodim uchun: istalgan oʻquvchini tanlab, uning ota-onasi koʻradigan sahifani ochish */
export function PreviewSearch({ onPick }: { onPick: (c: ChildView) => void }) {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);
  const found = useQuery({ queryKey: ["children-preview", q], queryFn: () => api.childrenPreview(q), enabled: q.length >= 2 });
  const active = q.length >= 2;
  return (
    <div className="flex flex-col gap-1.5" data-testid="child-preview">
      <Search label="Oʻquvchini tanlang: ism yoki telefon" value={text} onChange={(e) => setText(e.target.value)} />
      <p className="px-1 text-ds-xs text-ds-ink2">Faqat xodimga koʻrinadi: tanlangan oʻquvchining ota-onasi nimani koʻrishini ochadi.</p>
      {active && found.isError && <p className="px-1 text-ds-sm text-ds-pen">{found.error.message}</p>}
      {active && found.data && (
        <Card flush>
          {found.data.length ? (
            <List>
              {found.data.map((c) => (
                <Row
                  key={c.id}
                  title={c.name}
                  sub={c.groupName ? `${c.groupName} guruhi` : "Guruhsiz"}
                  onClick={() => {
                    onPick(c);
                    setText("");
                    setQ("");
                  }}
                />
              ))}
            </List>
          ) : (
            <p className="p-4 text-ds-sm text-ds-ink2">Oʻquvchi topilmadi. Ism yoki raqamni boshqacha yozib koʻring.</p>
          )}
        </Card>
      )}
    </div>
  );
}
