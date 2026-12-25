import { cx } from "@onatili/ui";
import { useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { Channel } from "../components/announce/Channel";
import { NewChatModal } from "../components/NewChatModal";
import { TgChatList } from "../components/tg/TgChatList";
import { TgChatView } from "../components/tg/TgChatView";
import { R } from "../lib/routes";
import { can } from "../lib/session";

/**
 * Xabarlar (Telegram kabi): chapda suhbatlar va qadalgan «Eʼlonlar», oʻngda ochilgani. Telefonda roʻyxat → suhbat.
 * `/elonlar` ham shu sahifa: «Eʼlonlar» kanali ochiq turadi. Suhbatlarga ruxsati yoʻq xodim faqat kanalni koʻradi.
 */
export function MessagesPage() {
  const { userId } = useParams();
  const [compose, setCompose] = useState(false);
  const announce = useLocation().pathname.startsWith(R.announcements);
  const chats = can("PARENTS");
  const open = announce || !!userId;
  return (
    <div className="relative flex h-[calc(100dvh-3rem-3.5rem-var(--safe-top)-var(--safe-bottom))] min-h-0 bg-ds-paper md:h-[calc(100dvh-var(--safe-top))]">
      {compose && <NewChatModal onClose={() => setCompose(false)} />}
      {chats && (
        // Suhbat ochiqligida ham joyida qoladi: qaytganda qidiruv, papka va surilgan joyi saqlanadi
        <aside className={cx("min-h-0 w-full border-ds-line lg:w-[360px] lg:flex-none lg:border-r", open && "max-lg:invisible")}>
          <TgChatList active={userId} announce={announce} onCompose={() => setCompose(true)} />
        </aside>
      )}
      <div className={cx("min-h-0 min-w-0 lg:relative lg:flex-1", !open && "max-lg:hidden")}>
        {announce ? (
          <Channel />
        ) : userId ? (
          <TgChatView key={userId} userId={userId} />
        ) : (
          <p className="grid h-full place-items-center bg-ds-ground font-ds text-ds-ink2">Suhbatni tanlang</p>
        )}
      </div>
    </div>
  );
}
