import { CHAT_MEDIA_LABELS, type ChatMessageView } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { CheckCheck } from "lucide-react";
import { Fragment } from "react";
import { chatApi } from "../../lib/chat-api";
import { dayLabel, hhmm } from "./tg-ui";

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
    <button type="button" onClick={open} className="mb-1 text-sm font-semibold underline-offset-2 hover:underline">
      {q.isPending && inline ? "Yuklanmoqda…" : `${CHAT_MEDIA_LABELS[m.mediaKind]} · ochish`}
    </button>
  );
}

/** Telegram «xizmat xabari»: markazda, shaffof qora fonda (faollik va odamning bot amallari) */
function Service({ m }: { m: ChatMessageView }) {
  return (
    <div className="flex justify-center px-6">
      <span className={`max-w-full rounded-2xl px-3 py-1 text-center text-[13px] leading-snug text-white ${m.problem ? "bg-red-600/85" : "bg-black/25"}`}>
        {m.text} <span className="whitespace-nowrap text-[11px] text-white/75">· {hhmm(m.createdAt)}</span>
      </span>
    </div>
  );
}

function Bubble({ m }: { m: ChatMessageView }) {
  const out = m.direction === "OUT";
  const bot = m.via === "system";
  const tone = m.problem ? "bg-red-50 text-red-900 ring-1 ring-red-200" : out ? (bot ? "bg-[#f3fbe9] text-ink" : "bg-[#e1f8cd] text-ink") : "bg-white text-ink";
  const meta = [bot ? "🤖 Bot" : out ? m.authorName : null, m.via === "app" ? "ilovadan" : m.via === "admin" && out ? "paneldan" : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className={`flex px-3 ${out ? "justify-end" : "justify-start"}`}>
      <div
        className={`relative max-w-[min(85%,560px)] rounded-2xl px-3 pb-1.5 pt-1.5 shadow-[0_1px_1px_rgba(0,0,0,.12)] ${tone} ${out ? "rounded-br-md" : "rounded-bl-md"}`}
      >
        {meta && <p className={`mb-0.5 text-xs font-semibold ${bot ? "text-ink-4" : "text-brand-fg"}`}>{meta}</p>}
        <Media m={m} />
        {m.text && <p className={`whitespace-pre-wrap break-words leading-snug ${bot ? "text-[14px] text-ink-2" : "text-[15px]"}`}>{m.text}</p>}
        <p className={`-mb-0.5 mt-0.5 flex items-center justify-end gap-1 text-[11px] ${out ? "text-[#5ca853]" : "text-ink-4"}`}>
          {hhmm(m.createdAt)}
          {out && !m.problem && <CheckCheck size={14} />}
        </p>
      </div>
    </div>
  );
}

/** Butun yozishma: kun ajratgichlari, xabarlar, xizmat xabarlari */
export function TgMessages({ messages }: { messages: ChatMessageView[] }) {
  return (
    <div className="space-y-1.5 py-3">
      {messages.map((m, i) => {
        const day = dayLabel(m.createdAt);
        const prev = messages[i - 1];
        const service = m.via === "event" || (m.via === "system" && m.direction === "IN");
        return (
          <Fragment key={m.id}>
            {(!prev || dayLabel(prev.createdAt) !== day) && (
              <div className="flex justify-center py-2">
                <span className="rounded-full bg-black/25 px-3 py-0.5 text-[13px] font-medium text-white">{day}</span>
              </div>
            )}
            {service ? <Service m={m} /> : <Bubble m={m} />}
          </Fragment>
        );
      })}
    </div>
  );
}
