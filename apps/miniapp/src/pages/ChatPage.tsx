import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Send } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { ChatBubble, dayTitle } from "../components/ChatBubble";
import { FullPage } from "../components/FullPage";
import { api } from "../lib/api";
import { useBackButton } from "../lib/hooks";

/** Ustoz bilan yozishma: ota-ona va o'quvchi. Botga yozilgani ham, shu yerdan yozilgani ham bir joyda */
export function ChatPage() {
  useBackButton();
  const qc = useQueryClient();
  const chat = useQuery({ queryKey: ["my-chat"], queryFn: api.myChat, refetchInterval: 15_000 });
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const send = useMutation({
    mutationFn: () => api.sendChat(text),
    onSuccess: (d) => {
      qc.setQueryData(["my-chat"], d);
      setText("");
    },
  });
  const count = chat.data?.messages.length ?? 0;
  // Jingalak qavs shart: yangi Chrome'da scrollIntoView Promise qaytaradi, React uni tozalash funksiyasi deb chaqirib yiqiladi
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [count]);
  const msgs = chat.data?.messages ?? [];

  const composer = (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim() && !send.isPending) send.mutate();
      }}
    >
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={Math.min(5, Math.max(1, text.split("\n").length))}
        maxLength={3000}
        placeholder="Xabar yozing…"
        className="min-h-[44px] flex-1 resize-none rounded-2xl border border-hint/20 bg-surface px-4 py-2.5 text-base outline-none focus:border-brand"
      />
      <button
        type="submit"
        aria-label="Yuborish"
        disabled={!text.trim() || send.isPending}
        className="tap flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand text-white disabled:opacity-40"
      >
        <Send size={19} />
      </button>
    </form>
  );

  return (
    <FullPage bottom={composer}>
      <div className="mb-4 px-1">
        <h1 className="text-xl font-extrabold">Ustozga yozish</h1>
        <p className="text-sm text-hint">{chat.data?.teacher ?? "Ustoz"} · javob shu yerga va Telegram'dagi botga keladi</p>
      </div>
      {chat.isPending && <div className="skeleton h-40" />}
      {send.isError && <p className="mb-3 rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{send.error.message}</p>}
      {chat.data && msgs.length === 0 && (
        <div className="card flex flex-col items-center gap-2 py-8 text-center">
          <MessageCircle className="text-brand" />
          <p className="font-bold">Savolingizni yozing</p>
          <p className="text-sm text-hint">
            Dars, to'lov yoki farzandingiz haqida — ustoz o'qib, javob beradi. Botga to'g'ridan-to'g'ri yozsangiz ham bo'ladi (rasm, ovozli xabar).
          </p>
        </div>
      )}
      <div className="space-y-2">
        {msgs.map((m, i) => {
          const day = dayTitle(m.createdAt);
          const prev = msgs[i - 1];
          const showDay = !prev || dayTitle(prev.createdAt) !== day;
          return (
            <Fragment key={m.id}>
              {showDay && <p className="py-2 text-center text-xs font-semibold text-hint">{day}</p>}
              <ChatBubble m={m} />
            </Fragment>
          );
        })}
      </div>
      <div ref={end} />
    </FullPage>
  );
}
