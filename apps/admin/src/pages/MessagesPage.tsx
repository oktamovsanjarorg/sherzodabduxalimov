import { MessageCircle } from "lucide-react";
import { useState } from "react";
import { useParams } from "react-router-dom";
import { NewChatModal } from "../components/NewChatModal";
import { TgChatList } from "../components/tg/TgChatList";
import { TgChatView } from "../components/tg/TgChatView";
import { WALLPAPER } from "../components/tg/tg-ui";

/**
 * Xabarlar — Telegram kabi: ustoz go'yo botning o'zi. Chapda hamma suhbatlar (yozganlar va ilovada faollar),
 * o'ngda bitta odam bilan butun jarayon: u yozgani, bot yuborgani, ilovadagi ishlari va muammolar.
 * Telefonda ro'yxat → chat (Telegram kabi)
 */
export function MessagesPage() {
  const { userId } = useParams();
  const [compose, setCompose] = useState(false);
  return (
    <div className="flex h-[calc(100dvh-3rem-3.5rem-var(--safe-top)-var(--safe-bottom))] min-h-0 md:h-[calc(100dvh-var(--safe-top))]">
      {compose && <NewChatModal onClose={() => setCompose(false)} />}
      <aside className={`min-h-0 w-full border-r border-line md:block md:w-[360px] md:shrink-0 ${userId ? "hidden" : "block"}`}>
        <TgChatList active={userId} onCompose={() => setCompose(true)} />
      </aside>
      <section className={`min-h-0 min-w-0 flex-1 ${userId ? "block" : "hidden md:block"}`}>
        {userId ? (
          <TgChatView key={userId} userId={userId} />
        ) : (
          <div className="grid h-full place-items-center" style={WALLPAPER}>
            <span className="flex items-center gap-2 rounded-full bg-black/25 px-4 py-1.5 text-sm text-white">
              <MessageCircle size={16} /> Suhbatni tanlang
            </span>
          </div>
        )}
      </section>
    </div>
  );
}
