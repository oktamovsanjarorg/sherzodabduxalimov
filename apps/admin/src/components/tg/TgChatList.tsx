import type { ChatListFilter } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { PenSquare, Search, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { chatApi } from "../../lib/chat-api";
import { TgAvatar, listTime } from "./tg-ui";

const FILTERS: [ChatListFilter, string][] = [
  ["all", "Hammasi"],
  ["waiting", "Javob kutmoqda"],
  ["problems", "⚠️ Muammolar"],
];

/** Chap panel: suhbatlar ro'yxati (Telegram kabi) */
export function TgChatList({ active, onCompose }: { active?: string; onCompose: () => void }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<ChatListFilter>("all");
  const list = useQuery({ queryKey: ["chat", "list", q, filter], queryFn: () => chatApi.threads(q, filter), refetchInterval: 10_000 });
  const rows = list.data ?? [];
  return (
    <div className="flex h-full min-h-0 flex-col bg-surface">
      <div className="flex items-center gap-2 px-3 pb-2 pt-3">
        <label className="flex h-10 flex-1 items-center gap-2 rounded-full bg-surface-3 px-3.5 text-ink-3">
          <Search size={17} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Qidirish"
            className="min-w-0 flex-1 bg-transparent text-[16px] sm:text-[15px] text-ink outline-none"
          />
          {q && (
            <button type="button" aria-label="Tozalash" onClick={() => setQ("")}>
              <X size={16} />
            </button>
          )}
        </label>
        <button
          type="button"
          onClick={onCompose}
          aria-label="Yangi xabar"
          title="Yangi xabar"
          className="grid h-10 w-10 place-items-center rounded-full text-brand-fg hover:bg-surface-3"
        >
          <PenSquare size={20} />
        </button>
      </div>
      <div className="no-scrollbar hscroll flex gap-1 overflow-x-auto border-b border-line px-3">
        {FILTERS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`shrink-0 border-b-2 px-2.5 pb-2 pt-1 text-sm font-semibold ${filter === k ? "border-brand text-brand-fg" : "border-transparent text-ink-3"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {list.isPending && <li className="p-6 text-center text-sm text-ink-4">Yuklanmoqda…</li>}
        {list.data && !rows.length && (
          <li className="p-6 text-center text-sm text-ink-4">
            {filter === "waiting" ? "Hammasiga javob berilgan" : filter === "problems" ? "Muammo yo'q" : "Suhbat yo'q"}
          </li>
        )}
        {rows.map((r) => {
          const on = r.userId === active;
          return (
            <li key={r.userId}>
              <Link to={`/messages/${r.userId}`} className={`flex items-center gap-3 px-3 py-2 ${on ? "bg-brand text-white" : "hover:bg-surface-2"}`}>
                <TgAvatar id={r.userId} name={r.name} size={50} />
                <span className="min-w-0 flex-1 border-b border-line/60 py-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-semibold">{r.name}</span>
                    <span className={`shrink-0 text-xs ${on ? "text-white/80" : "text-ink-4"}`}>{listTime(r.lastAt)}</span>
                  </span>
                  <span className="mt-0.5 flex items-center justify-between gap-2">
                    <span className={`truncate text-sm ${on ? "text-white/85" : "text-ink-3"}`}>
                      {r.lastDirection === "OUT" && !r.lastText.startsWith("🤖") ? <span className={on ? "" : "text-brand-fg"}>Siz: </span> : null}
                      {r.lastText}
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      {r.problem && <span className="grid h-5 w-5 place-items-center rounded-full bg-red-500 text-[11px] font-bold text-white">!</span>}
                      {r.waiting > 0 && (
                        <span
                          className={`grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold ${on ? "bg-white text-brand" : "bg-brand text-white"}`}
                        >
                          {r.waiting}
                        </span>
                      )}
                    </span>
                  </span>
                  {r.about && (
                    <span className={`block truncate text-[11px] ${on ? "text-white/70" : "text-ink-4"}`}>
                      {r.role === "PARENT" ? `👨‍👩‍👦 ${r.about}` : `🎓 ${r.about}`}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
