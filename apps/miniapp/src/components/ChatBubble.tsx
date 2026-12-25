import { CHAT_MEDIA_LABELS, tashkentToday, type ChatMessageView } from "@onatili/shared";
import { cx } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { dayMonth, nearDay, ymdOfIso } from "../lib/dates";

/** Vaqt va kun Toshkent boʻyicha: telefon soati boshqa mintaqada boʻlsa ham ustoznikidek */
const time = (iso: string) => new Date(Date.parse(iso) + 5 * 3600_000).toISOString().slice(11, 16);

/** Yozishmadagi rasm yoki ovoz: avtorizatsiya bilan yuklanadi */
function Media({ m }: { m: ChatMessageView }) {
  const playable = m.mediaKind === "photo" || m.mediaKind === "voice" || m.mediaKind === "audio";
  const q = useQuery({ queryKey: ["chat-media", m.id], queryFn: () => api.chatMedia(m.id), enabled: playable, staleTime: Infinity, retry: 1 });
  if (!m.mediaKind) return null;
  if (playable && q.data) {
    return m.mediaKind === "photo" ? (
      <img src={q.data} alt="Rasm" className="mb-1 max-h-72 max-w-full rounded-ds-ctl" />
    ) : (
      <audio controls src={q.data} className="mb-1 w-56 max-w-full" />
    );
  }
  return <p className="mb-1 text-sm font-semibold text-ds-ink2">{q.isPending && playable ? "Yuklanmoqda…" : CHAT_MEDIA_LABELS[m.mediaKind]}</p>;
}

/** Bitta xabar: oʻzimniki oʻngda (och yashil), ustozniki chapda (oq), ismi vaqt yonida */
export function ChatBubble({ m }: { m: ChatMessageView }) {
  const mine = m.direction === "IN";
  return (
    <div
      data-testid="chat-bubble"
      data-mine={mine}
      className={cx("max-w-[82%] rounded-2xl px-3 py-[9px]", mine ? "self-end rounded-br-[5px] bg-ds-mine" : "self-start rounded-bl-[5px] bg-ds-paper")}
    >
      <Media m={m} />
      {m.text && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.text}</p>}
      <p className="mt-0.5 text-right text-ds-nav text-ds-ink2">{mine || !m.authorName ? time(m.createdAt) : `${m.authorName}, ${time(m.createdAt)}`}</p>
    </div>
  );
}

/** Kun ajratgichi: «Bugun», «Kecha», «16-dekabr» yoki boshqa yil boʻlsa «16-dekabr, 2025» */
export function dayTitle(iso: string) {
  const today = tashkentToday();
  const day = ymdOfIso(iso);
  const near = nearDay(day, today);
  if (near) return near === "bugun" ? "Bugun" : "Kecha";
  return day.slice(0, 4) === today.slice(0, 4) ? dayMonth(day) : `${dayMonth(day)}, ${day.slice(0, 4)}`;
}
