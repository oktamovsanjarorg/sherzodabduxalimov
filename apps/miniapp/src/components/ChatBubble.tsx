import { CHAT_MEDIA_LABELS, type ChatMessageView } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";

const time = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** Yozishmadagi rasm yoki ovoz: avtorizatsiya bilan yuklanadi */
function Media({ m }: { m: ChatMessageView }) {
  const playable = m.mediaKind === "photo" || m.mediaKind === "voice" || m.mediaKind === "audio";
  const q = useQuery({ queryKey: ["chat-media", m.id], queryFn: () => api.chatMedia(m.id), enabled: playable, staleTime: Infinity, retry: 1 });
  if (!m.mediaKind) return null;
  if (playable && q.data) {
    return m.mediaKind === "photo" ? (
      <img src={q.data} alt="" className="mb-1 max-h-72 w-full rounded-xl object-cover" />
    ) : (
      <audio controls src={q.data} className="mb-1 w-56 max-w-full" />
    );
  }
  return <p className="mb-1 text-sm font-semibold opacity-80">{q.isPending && playable ? "Yuklanmoqda…" : CHAT_MEDIA_LABELS[m.mediaKind]}</p>;
}

/** Bitta xabar: o'zimniki o'ngda (rangli), ustozniki chapda */
export function ChatBubble({ m }: { m: ChatMessageView }) {
  const mine = m.direction === "IN";
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[85%] rounded-2xl px-3.5 py-2 ${mine ? "rounded-br-md bg-brand text-white" : "rounded-bl-md bg-section shadow-sm"}`}>
        {!mine && <p className="mb-0.5 text-xs font-bold text-brand">{m.authorName}</p>}
        <Media m={m} />
        {m.text && <p className="whitespace-pre-wrap break-words text-[15px] leading-snug">{m.text}</p>}
        <p className={`mt-0.5 text-right text-[10px] ${mine ? "text-white/70" : "text-hint"}`}>{time(m.createdAt)}</p>
      </div>
    </div>
  );
}

/** Kun ajratgichi: «Bugun», «Kecha» yoki sana */
export function dayTitle(iso: string) {
  const d = new Date(iso);
  const key = (x: Date) => x.toDateString();
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (key(d) === key(today)) return "Bugun";
  if (key(d) === key(yesterday)) return "Kecha";
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
}
