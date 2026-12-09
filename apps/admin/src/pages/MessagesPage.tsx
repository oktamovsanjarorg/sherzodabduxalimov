import { useQuery } from "@tanstack/react-query";
import { MessageCircle, PenSquare } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ChatThreadView } from "../components/ChatThreadView";
import { Badge, Empty, PageHeader, Spinner } from "../components/ui";
import { NewChatModal } from "../components/NewChatModal";
import { Chips, SearchBox } from "../components/ui-lists";
import { chatApi } from "../lib/chat-api";
import { fmtShortDateTime } from "../lib/format";

/**
 * Xabarlar: ota-ona va o'quvchilar botga (yoki ilovadan) yozgan xabarlar. Javob kutayotganlari tepada.
 * Ustoz Telegram'dagi kartaga Reply qilib ham javob bera oladi — ikkalasi shu yerda bitta yozishma
 */
export function MessagesPage() {
  const { userId } = useParams();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "waiting">("all");
  const [compose, setCompose] = useState(false);
  const list = useQuery({ queryKey: ["chat", "list", q, filter], queryFn: () => chatApi.threads(q, filter === "waiting"), refetchInterval: 15_000 });
  const rows = list.data ?? [];
  const waiting = rows.filter((r) => r.waiting > 0).length;

  return (
    <>
      <PageHeader
        title="Xabarlar"
        subtitle="Botdagi hamma yozishma: odamlar yozgani, bot yuborgani (🤖) va sizning javoblaringiz. Istalgan odamga «Yangi xabar» orqali yozing."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setCompose(true)}>
            <PenSquare size={16} /> Yangi xabar
          </button>
        }
      />
      {compose && <NewChatModal onClose={() => setCompose(false)} />}
      <div className="grid gap-4 md:grid-cols-[minmax(260px,340px)_1fr]">
        <section className={`card p-3 ${userId ? "hidden md:block" : ""}`}>
          <SearchBox value={q} onChange={setQ} placeholder="Ism yoki farzand" />
          <Chips
            className="mt-3"
            value={filter}
            onChange={setFilter}
            options={[
              ["all", "Hammasi"],
              ["waiting", `Javob kutmoqda${filter === "all" && waiting ? ` (${waiting})` : ""}`],
            ]}
          />
          {list.isPending && <Spinner className="m-4 text-ink-4" />}
          {list.data && rows.length === 0 && (
            <Empty
              Icon={MessageCircle}
              title={filter === "waiting" ? "Hammasiga javob berilgan" : "Xabar yo'q"}
              hint="Ota-ona botga yozsa, shu yerda paydo bo'ladi."
            />
          )}
          <ul className="mt-2 max-h-[70vh] space-y-1 overflow-y-auto">
            {rows.map((r) => (
              <li key={r.userId}>
                <Link
                  to={`/messages/${r.userId}`}
                  className={`block rounded-xl px-3 py-2.5 transition-colors ${r.userId === userId ? "bg-brand-soft" : "hover:bg-surface-2"}`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold">{r.name}</span>
                    <span className="shrink-0 text-[11px] text-ink-4">{fmtShortDateTime(r.lastAt)}</span>
                  </span>
                  {r.about && <span className="block truncate text-xs text-ink-3">{r.role === "PARENT" ? `Farzandi: ${r.about}` : r.about}</span>}
                  <span className="mt-0.5 flex items-center justify-between gap-2">
                    <span className={`truncate text-sm ${r.waiting ? "font-semibold text-ink" : "text-ink-3"}`}>
                      {r.lastDirection === "OUT" && !r.lastText.startsWith("🤖") ? "Siz: " : ""}
                      {r.lastText}
                    </span>
                    {r.waiting > 0 && <Badge tone="amber">{r.waiting}</Badge>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className={`card p-4 ${userId ? "" : "hidden md:block"}`}>
          {userId ? <ChatThreadView key={userId} userId={userId} /> : <Empty Icon={MessageCircle} title="Suhbatni tanlang" hint="Chapdagi ro'yxatdan." />}
        </section>
      </div>
    </>
  );
}
