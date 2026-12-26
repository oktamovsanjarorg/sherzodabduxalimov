import { CHAT_MEDIA_LABELS, type ChatMessageView } from "@onatili/shared";
import { cx } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { Fragment } from "react";
import { chatApi } from "../../lib/chat-api";
import { dayLabel, DayMark, hhmm } from "./tg-ui";

function Media({ m }: { m: ChatMessageView }) {
  const inline = m.mediaKind === "photo" || m.mediaKind === "voice" || m.mediaKind === "audio";
  const q = useQuery({ queryKey: ["chat-media", m.id], queryFn: () => chatApi.media(m.id), enabled: inline, staleTime: Infinity, retry: 1 });
  if (!m.mediaKind) return null;
  if (inline && q.data)
    return m.mediaKind === "photo" ? (
      <a href={q.data} target="_blank" rel="noreferrer" className="-mx-1.5 -mt-0.5 mb-1 block">
        <img src={q.data} alt="" className="max-h-80 w-full rounded-xl object-cover" />
      </a>
    ) : (
      <audio controls src={q.data} className="mb-1 w-64 max-w-full" />
    );
  const open = () => void chatApi.media(m.id).then((url) => window.open(url, "_blank"));
  return (
    <button type="button" onClick={open} className="mb-1 min-h-8 text-[15px] font-semibold text-ds-brand-ink underline-offset-2 hover:underline">
      {q.isPending && inline ? "Yuklanmoqda…" : `${CHAT_MEDIA_LABELS[m.mediaKind]} · ochish`}
    </button>
  );
}

/** Faollik va botdagi amal: markazda kulrang bir qator */
function Service({ m }: { m: ChatMessageView }) {
  return (
    <p className={cx("my-1 max-w-[90%] self-center text-center text-[13px] leading-snug [overflow-wrap:anywhere]", m.problem ? "text-ds-pen" : "text-ds-ink2")}>
      {m.text} · {hhmm(m.createdAt)}
    </p>
  );
}

/** Pufakcha: oʻngda ustoz va bot yozgani, chapda odam. Vaqt oxirgi qatorda; yetmagan boʻlsa qizil yozuv */
function Bubble({ m, next }: { m: ChatMessageView; next: boolean }) {
  const out = m.direction === "OUT";
  const from = m.via === "system" ? "Bot" : out ? m.authorName : null;
  const via = m.via === "app" ? "ilovadan" : null;
  return (
    <div
      data-testid="bubble"
      className={cx(
        "max-w-[80%] px-3 py-2 text-[16px] leading-[1.35] [overflow-wrap:anywhere] lg:max-w-[60%]",
        out ? "self-end rounded-[16px_16px_5px_16px] bg-ds-mine" : "self-start rounded-[16px_16px_16px_5px] bg-ds-paper",
        next && "-mt-[3px]",
      )}
    >
      {from && !next && <p className="text-[13px] font-semibold text-ds-brand-ink">{from}</p>}
      <Media m={m} />
      {m.text && <span className="whitespace-pre-wrap">{m.text}</span>}
      <span className="float-right ml-2.5 mt-1.5 whitespace-nowrap text-[12px] leading-[1.35] text-ds-ink2">
        {[via, hhmm(m.createdAt)].filter(Boolean).join(" · ")}
        {out && !m.problem && " ✓"}
      </span>
      {m.problem && <span className="clear-both block pt-0.5 text-[13px] text-ds-pen">muammo bor</span>}
    </div>
  );
}

const isService = (m: ChatMessageView) => m.via === "event" || (m.via === "system" && m.direction === "IN");
const sender = (m: ChatMessageView) => `${m.direction}:${m.via === "system"}:${m.authorName ?? ""}`;

/** Butun yozishma: kun ajratgichlari, xabarlar, xizmat xabarlari */
export function TgMessages({ messages }: { messages: ChatMessageView[] }) {
  return (
    <>
      {messages.map((m, i) => {
        const day = dayLabel(m.createdAt);
        const prev = messages[i - 1];
        const sameDay = !!prev && dayLabel(prev.createdAt) === day;
        return (
          <Fragment key={m.id}>
            {!sameDay && <DayMark>{day}</DayMark>}
            {isService(m) ? <Service m={m} /> : <Bubble m={m} next={sameDay && !isService(prev) && sender(prev) === sender(m)} />}
          </Fragment>
        );
      })}
    </>
  );
}
