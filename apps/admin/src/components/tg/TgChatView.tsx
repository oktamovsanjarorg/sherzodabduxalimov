import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, Phone, Send, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { errMsg } from "../../lib/api";
import { chatApi } from "../../lib/chat-api";
import { useToast } from "../../lib/toast";
import { TgMessages } from "./TgMessages";
import { TgAvatar, WALLPAPER } from "./tg-ui";

/** O'ng panel: bitta suhbat (Telegram kabi). Ustoz yozgani bot orqali egasiga boradi */
export function TgChatView({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const q = useQuery({ queryKey: ["chat", userId], queryFn: () => chatApi.thread(userId), refetchInterval: 8_000 });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["chat", "list"] });
    void qc.invalidateQueries({ queryKey: ["dashboard"] });
  };
  const send = useMutation({
    mutationFn: () => chatApi.reply(userId, text),
    onSuccess: (d) => {
      qc.setQueryData(["chat", userId], d);
      setText("");
      refresh();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const done = useMutation({ mutationFn: () => chatApi.handled(userId), onSuccess: refresh, onError: (e) => toast(errMsg(e), "error") });
  const count = q.data?.messages.length ?? 0;
  // Jingalak qavs shart: yangi Chrome'da scrollIntoView Promise qaytaradi, React uni tozalash funksiyasi deb chaqirib yiqiladi
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [count, userId]);

  const t = q.data;
  const u = t?.user;
  const waiting = t?.messages.filter((m) => m.via !== "system" && m.via !== "event").at(-1)?.direction === "IN";
  const sub = u
    ? u.role === "PARENT"
      ? `ota-ona · ${u.students.map((s) => s.name).join(", ") || "farzand ulanmagan"}`
      : `o'quvchi${u.students[0]?.groupName ? ` · ${u.students[0].groupName}` : ""}`
    : "";
  const submit = () => text.trim() && !send.isPending && send.mutate();

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-2 sm:px-4">
        <Link to="/messages" aria-label="Orqaga" className="grid h-10 w-10 place-items-center rounded-full text-ink-3 hover:bg-surface-3 md:hidden">
          <ArrowLeft size={20} />
        </Link>
        {u && <TgAvatar id={u.id} name={u.name} size={40} />}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold leading-tight">{u?.name ?? "…"}</p>
          <p className="truncate text-[13px] text-ink-4">{sub}</p>
        </div>
        {waiting && (
          <button
            type="button"
            onClick={() => done.mutate()}
            title="Javob shart emas"
            className="flex h-9 items-center gap-1 rounded-full px-3 text-sm font-semibold text-ink-3 hover:bg-surface-3"
          >
            <Check size={16} /> <span className="hidden sm:inline">Javob shart emas</span>
          </button>
        )}
        {u?.phone && (
          <a href={`tel:${u.phone}`} title={u.phone} className="grid h-10 w-10 place-items-center rounded-full text-ink-3 hover:bg-surface-3">
            <Phone size={19} />
          </a>
        )}
        {u?.students[0] && (
          <Link
            to={`/students/${u.students[0].studentId}`}
            title="O'quvchi sahifasi"
            className="grid h-10 w-10 place-items-center rounded-full text-ink-3 hover:bg-surface-3"
          >
            <UserRound size={19} />
          </Link>
        )}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto" style={WALLPAPER}>
        {q.isPending && <p className="p-6 text-center text-sm text-ink-3">Yuklanmoqda…</p>}
        {q.isError && <p className="p-6 text-center text-sm text-red-700">{errMsg(q.error)}</p>}
        {t && !t.messages.length && <p className="p-6 text-center text-sm text-ink-3">Hali hech narsa yo'q. Birinchi bo'lib yozing.</p>}
        {t && <TgMessages messages={t.messages} />}
        <div ref={end} />
      </div>
      {u && !u.reachable ? (
        <p className="shrink-0 border-t border-line bg-surface px-4 py-3 text-center text-sm text-ink-3">Bu odam botga kirmagan: xabar yetib bormaydi.</p>
      ) : (
        <form
          className="flex shrink-0 items-end gap-2 border-t border-line bg-surface px-2 py-2 sm:px-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            rows={Math.min(6, Math.max(1, text.split("\n").length))}
            maxLength={3000}
            placeholder="Xabar yozing…"
            className="max-h-40 min-h-[42px] flex-1 resize-none rounded-2xl bg-surface-3 px-4 py-2.5 text-base outline-none"
          />
          <button
            type="submit"
            aria-label="Yuborish"
            disabled={!text.trim() || send.isPending}
            className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-full bg-brand text-white disabled:opacity-40"
          >
            <Send size={19} />
          </button>
        </form>
      )}
    </div>
  );
}
