import { CHAT_MEDIA_LABELS, type ChatMessageView, type ChatThread } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AtSign, Check, ChevronLeft, Phone, Send } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Badge, Spinner } from "./ui";
import { errMsg } from "../lib/api";
import { chatApi } from "../lib/chat-api";
import { fmtShortDateTime } from "../lib/format";
import { useToast } from "../lib/toast";

function Media({ m }: { m: ChatMessageView }) {
  const inline = m.mediaKind === "photo" || m.mediaKind === "voice" || m.mediaKind === "audio";
  const q = useQuery({ queryKey: ["chat-media", m.id], queryFn: () => chatApi.media(m.id), enabled: inline, staleTime: Infinity, retry: 1 });
  if (!m.mediaKind) return null;
  if (inline && q.data)
    return m.mediaKind === "photo" ? (
      <a href={q.data} target="_blank" rel="noreferrer">
        <img src={q.data} alt="" className="mb-1 max-h-80 rounded-xl object-cover" />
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

/** Botning o'zi yuborgan xabari yoki odamning bot amali (/start, raqam): ixcham, kulrang */
function SystemLine({ m }: { m: ChatMessageView }) {
  const out = m.direction === "OUT";
  return (
    <div className={`flex ${out ? "justify-end" : "justify-start"}`}>
      <div className="max-w-[85%] rounded-xl border border-dashed border-line-strong bg-surface px-3 py-1.5 text-ink-3">
        <Media m={m} />
        {m.text && <p className="line-clamp-6 whitespace-pre-wrap break-words text-[13px] leading-snug">{m.text}</p>}
        <p className="mt-0.5 text-right text-[11px] text-ink-4">
          {out ? "🤖 Bot" : "⚙️ Amal"} · {fmtShortDateTime(m.createdAt)}
        </p>
      </div>
    </div>
  );
}

function Bubble({ m }: { m: ChatMessageView }) {
  if (m.via === "system") return <SystemLine m={m} />;
  const out = m.direction === "OUT";
  return (
    <div className={`flex ${out ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[85%] rounded-2xl px-3.5 py-2 ${out ? "rounded-br-md bg-brand text-white" : "rounded-bl-md bg-surface-2 text-ink"}`}>
        <Media m={m} />
        {m.text && <p className="whitespace-pre-wrap break-words text-[15px] leading-snug">{m.text}</p>}
        <p className={`mt-0.5 text-right text-[11px] ${out ? "text-white/75" : "text-ink-4"}`}>
          {out && m.authorName ? `${m.authorName} · ` : ""}
          {m.via === "app" ? "ilovadan · " : m.via === "admin" && out ? "paneldan · " : ""}
          {fmtShortDateTime(m.createdAt)}
        </p>
      </div>
    </div>
  );
}

function Header({ t, waiting }: { t: ChatThread; waiting: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const done = useMutation({
    mutationFn: () => chatApi.handled(t.user.id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["chat"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const u = t.user;
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
      <div className="min-w-0">
        <Link to="/messages" className="mb-1 inline-flex items-center gap-1 text-sm font-semibold text-ink-3 md:hidden">
          <ChevronLeft size={16} /> Xabarlar
        </Link>
        <p className="flex items-center gap-2 text-lg font-bold">
          {u.name} <Badge tone={u.role === "PARENT" ? "blue" : "gray"}>{u.role === "PARENT" ? "Ota-ona" : "O'quvchi"}</Badge>
        </p>
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-ink-3">
          {u.students.map((s) => (
            <Link key={s.studentId} to={`/students/${s.studentId}`} className="font-semibold text-brand-fg hover:underline">
              {u.role === "PARENT" ? `Farzandi: ${s.name}` : "O'quvchi sahifasi"}
              {s.groupName ? ` · ${s.groupName}` : ""}
            </Link>
          ))}
          {u.phone && (
            <a href={`tel:${u.phone}`} className="inline-flex items-center gap-1 hover:underline">
              <Phone size={13} /> {u.phone}
            </a>
          )}
          {u.username && (
            <a href={`https://t.me/${u.username}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
              <AtSign size={13} /> {u.username}
            </a>
          )}
        </div>
      </div>
      {waiting && (
        <button className="btn btn-secondary btn-sm" disabled={done.isPending} onClick={() => done.mutate()}>
          <Check size={15} /> Javob shart emas
        </button>
      )}
    </div>
  );
}

/** Bitta suhbat: xabarlar va javob yozish. Javob ota-onaga bot orqali boradi */
export function ChatThreadView({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [text, setText] = useState("");
  const q = useQuery({ queryKey: ["chat", userId], queryFn: () => chatApi.thread(userId), refetchInterval: 15_000 });
  const send = useMutation({
    mutationFn: () => chatApi.reply(userId, text),
    onSuccess: (d) => {
      qc.setQueryData(["chat", userId], d);
      setText("");
      void qc.invalidateQueries({ queryKey: ["chat", "list"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast("Javob yuborildi");
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  if (q.isPending) return <Spinner className="text-ink-4" />;
  if (q.isError) return <p className="text-sm text-ink-3">{errMsg(q.error)}</p>;
  const t = q.data;
  // Bot xabari javob kutmaydi: oxirgi «odam» xabariga qaraladi
  const last = t.messages.filter((m) => m.via !== "system").at(-1);
  return (
    <div className="flex flex-col gap-3">
      <Header t={t} waiting={last?.direction === "IN"} />
      <div className="flex max-h-[60vh] flex-col-reverse overflow-y-auto pr-1">
        <div className="space-y-2">
          {t.messages.map((m) => (
            <Bubble key={m.id} m={m} />
          ))}
        </div>
      </div>
      {t.user.reachable ? (
        <form
          className="flex flex-col gap-2 border-t border-line pt-3 sm:flex-row sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) send.mutate();
          }}
        >
          <textarea
            className="input min-h-[44px] w-full flex-1 resize-y"
            rows={2}
            maxLength={3000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Javob yozing… (Telegram'da bot orqali boradi)"
          />
          <button type="submit" className="btn btn-primary" disabled={!text.trim() || send.isPending}>
            <Send size={16} /> Yuborish
          </button>
        </form>
      ) : (
        <p className="text-sm text-ink-3">Bu odam botga kirmagan: javob yetib bormaydi. Telefon orqali bog'laning.</p>
      )}
    </div>
  );
}
