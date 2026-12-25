import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Badge, Modal, Spinner } from "./ui";
import { SearchBox } from "./ui-lists";
import { chatApi } from "../lib/chat-api";
import { R } from "../lib/routes";

/** «Yangi xabar»: botga kirgan istalgan ota-ona yoki o'quvchini topib, yozishmasini ochish */
export function NewChatModal({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState("");
  const navigate = useNavigate();
  const term = q.trim();
  const people = useQuery({ queryKey: ["chat-people", term], queryFn: () => chatApi.people(term), enabled: term.length >= 2 });
  return (
    <Modal title="Yangi xabar" onClose={onClose}>
      <SearchBox value={q} onChange={setQ} placeholder="Ism, @username, telefon yoki farzand ismi" />
      <div className="mt-3 min-h-[200px]">
        {term.length < 2 && <p className="px-1 text-sm text-ink-3">Kamida 2 harf yozing.</p>}
        {people.isFetching && <Spinner className="m-4 text-ink-4" />}
        {people.data?.length === 0 && <p className="px-1 text-sm text-ink-3">Hech kim topilmadi. Odam botga kirgan boʻlishi kerak.</p>}
        <ul className="space-y-1">
          {people.data?.map((p) => (
            <li key={p.userId}>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate(R.chat(p.userId));
                }}
                className="w-full rounded-xl px-3 py-2.5 text-left hover:bg-surface-2"
              >
                <span className="flex items-center gap-2 font-semibold">
                  {p.name} <Badge tone={p.role === "PARENT" ? "blue" : "gray"}>{p.role === "PARENT" ? "Ota-ona" : "Oʻquvchi"}</Badge>
                </span>
                <span className="block truncate text-xs text-ink-3">
                  {[p.about && (p.role === "PARENT" ? `Farzandi: ${p.about}` : p.about), p.username && `@${p.username}`].filter(Boolean).join(" · ")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
