import { type AnnounceRow, CHAT_LIST_ALL, type ChatFolder, type ChatListQuery, type ChatThreadRow } from "@onatili/shared";
import { cx, IconButton } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { ListFilter, Search, SquarePen, X } from "lucide-react";
import { useState } from "react";
import { api } from "../../lib/api";
import { useAnnouncements } from "../../lib/announce-api";
import { chatApi } from "../../lib/chat-api";
import { plainText } from "../../lib/format";
import { R } from "../../lib/routes";
import { can } from "../../lib/session";
import { useAdminToday } from "../../lib/today-api";
import { FOCUS } from "../PanelUi";
import { ChatFilterSheet, filterLabel, NO_FILTER } from "./ChatFilterSheet";
import { ChatRow, CountBadge } from "./ChatRow";
import { ChannelAvatar, listTime, TgAvatar } from "./tg-ui";

const FOLDERS: [ChatFolder, string][] = [
  ["all", "Hammasi"],
  ["waiting", "Oʻqilmagan"],
  ["students", "Oʻquvchilar"],
  ["parents", "Ota-onalar"],
];

/** Chap panel: suhbatlar roʻyxati (Telegram kabi). Tepasida «Eʼlonlar» qadalgan */
export function TgChatList({ active, announce, onCompose }: { active?: string; announce: boolean; onCompose: () => void }) {
  const [f, setF] = useState<ChatListQuery>(CHAT_LIST_ALL);
  const [filtering, setFiltering] = useState(false);
  const list = useQuery({ queryKey: ["chat", "list", f], queryFn: () => chatApi.threads(f), refetchInterval: 10_000 });
  const groups = (useQuery({ queryKey: ["groups"], queryFn: api.groups, staleTime: 60_000 }).data ?? []).filter((g) => g.isActive);
  const unread = useAdminToday().data?.todo.waitingMessages ?? 0;
  const set = (p: Partial<ChatListQuery>) => setF((x) => ({ ...x, ...p }));
  const label = filterLabel(f, groups);
  const searching = !!f.q.trim();
  return (
    <div className="flex h-full min-h-0 flex-col bg-ds-paper font-ds text-ds-base text-ds-ink">
      <div className="flex items-center justify-between pl-4 pr-2 pt-1 lg:pt-3">
        <h1 className="font-ds-serif text-ds-h1 font-semibold tracking-[-0.01em]">Xabarlar</h1>
        <IconButton label="Yangi xabar" onClick={onCompose}>
          <SquarePen size={21} aria-hidden="true" />
        </IconButton>
      </div>
      <Finder q={f.q} onQ={(q) => set({ q })} on={!!label} onFilter={() => setFiltering(true)} />
      {label && (
        <button
          type="button"
          aria-label={`Filtrni olib tashlash: ${label}`}
          onClick={() => set(NO_FILTER)}
          className={cx(
            "mx-3 mt-2 flex min-h-[36px] max-w-[calc(100%-24px)] items-center gap-2 self-start rounded-full bg-ds-soft px-3 text-[14px] text-ds-brand-ink",
            FOCUS,
          )}
        >
          <span className="truncate">{label}</span>
          <X size={15} className="flex-none" aria-hidden="true" />
        </button>
      )}
      <Folders value={f.folder} unread={unread} onChange={(folder) => set({ folder })} />
      <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain" data-testid="chat-list">
        {!searching && !label && f.folder === "all" && can("ANNOUNCE") && <Pinned active={announce} />}
        {list.data?.map((r) => (
          <li key={r.userId}>
            <Person r={r} active={r.userId === active} />
          </li>
        ))}
        <Nothing pending={list.isPending} failed={list.isError && !list.data} rows={list.data?.length} f={f} filtered={searching || !!label} />
      </ul>
      {filtering && <ChatFilterSheet value={f} onChange={set} groups={groups} onClose={() => setFiltering(false)} />}
    </div>
  );
}

function Finder({ q, onQ, on, onFilter }: { q: string; onQ: (q: string) => void; on: boolean; onFilter: () => void }) {
  return (
    <div className="mx-3 mt-1.5 flex h-11 flex-none items-center rounded-ds-ctl bg-ds-soft pl-3.5 text-ds-ink2 focus-within:shadow-[inset_0_0_0_1.5px_rgb(var(--ds-brand))]">
      <Search size={19} className="flex-none" aria-hidden="true" />
      <input
        value={q}
        onChange={(e) => onQ(e.target.value)}
        aria-label="Qidirish"
        placeholder="Qidirish"
        className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-[16px] text-ds-ink !outline-none !ring-0 !ring-offset-0 placeholder:text-ds-ink2"
      />
      {q && (
        <button type="button" aria-label="Tozalash" onClick={() => onQ("")} className={cx("grid h-11 w-9 place-items-center rounded-ds-ctl", FOCUS)}>
          <X size={17} aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        aria-label={on ? "Filtr (tanlangan)" : "Filtr"}
        onClick={onFilter}
        className={cx("relative grid size-11 flex-none place-items-center rounded-ds-ctl text-ds-brand-ink", FOCUS)}
      >
        <ListFilter size={20} aria-hidden="true" />
        {on && <span className="absolute right-2.5 top-2.5 size-2 rounded-full bg-ds-pen-fill" />}
      </button>
    </div>
  );
}

/** Papkalar: toʻrttalasi eng tor telefonga ham surilmasdan sigʻadi */
function Folders({ value, unread, onChange }: { value: ChatFolder; unread: number; onChange: (f: ChatFolder) => void }) {
  return (
    <div role="tablist" aria-label="Papkalar" className="mt-1 flex flex-none justify-between gap-1 border-b border-ds-line px-3 min-[380px]:px-4">
      {FOLDERS.map(([key, name]) => {
        const on = key === value;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(key)}
            className={cx(
              "flex min-h-ds-tap items-center gap-1 whitespace-nowrap text-[12.5px] min-[350px]:text-[13px] min-[380px]:gap-1.5 min-[380px]:text-[14.5px] lg:gap-1 lg:text-[13.5px]",
              on ? "text-ds-brand-ink shadow-[inset_0_-2.5px_0_rgb(var(--ds-brand))]" : "text-ds-ink2",
              FOCUS,
            )}
          >
            {name}
            {key === "waiting" && unread > 0 && (
              <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-ds-brand px-1 text-[11.5px] font-semibold text-white">
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function Person({ r, active }: { r: ChatThreadRow; active: boolean }) {
  const mine = r.lastDirection === "OUT" && !r.lastText.startsWith("🤖");
  return (
    <ChatRow
      to={R.chat(r.userId)}
      active={active}
      avatar={<TgAvatar id={r.userId} name={r.name} size={50} />}
      name={r.name}
      note={r.note}
      who={mine ? "Siz:" : undefined}
      text={r.lastText}
      time={`${mine ? "✓ " : ""}${listTime(r.lastAt)}`}
      badge={
        <>
          {r.problem && <span className="flex-none text-[13px] text-ds-pen">muammo bor</span>}
          {r.waiting > 0 && <CountBadge n={r.waiting} />}
        </>
      }
    />
  );
}

/** Oxirgi yuborilgan eʼlon matni va vaqti */
function Pinned({ active }: { active: boolean }) {
  const sentAt = (a: AnnounceRow) => a.sentAt ?? "";
  const last = useAnnouncements()
    .data?.filter((a) => a.status === "SENT")
    .sort((a, b) => sentAt(b).localeCompare(sentAt(a)))[0];
  return (
    <li>
      <ChatRow
        to={R.announcements}
        active={active}
        avatar={<ChannelAvatar size={50} />}
        name="Eʼlonlar"
        who={last ? "Siz:" : undefined}
        text={last ? plainText(last.text) : "Hammaga yoki guruhga birdan yozish"}
        time={last?.sentAt ? listTime(last.sentAt) : undefined}
        badge={
          <span role="img" aria-label="Qadalgan" className="flex-none text-[13px]">
            📌
          </span>
        }
      />
    </li>
  );
}

function Nothing(props: { pending: boolean; failed: boolean; rows?: number; f: ChatListQuery; filtered: boolean }) {
  const text = props.pending
    ? "Yuklanmoqda…"
    : props.failed
      ? "Roʻyxatni yuklab boʻlmadi. Internetni tekshiring, oʻzi qayta urinadi."
      : props.rows
        ? null
        : props.filtered
          ? "Hech kim topilmadi"
          : props.f.folder === "waiting"
            ? "Hammasiga javob berilgan"
            : "Suhbat yoʻq";
  return text ? <li className="px-6 py-8 text-center text-[14px] text-ds-ink2">{text}</li> : null;
}
