import type { AnnounceRow } from "@onatili/shared";
import { cx } from "@onatili/ui";
import { Fragment, useEffect, useRef, useState } from "react";
import { useMatch, useNavigate, useParams } from "react-router-dom";
import { errMsg } from "../../lib/api";
import { announceApi, isLeaving, useAnnouncements } from "../../lib/announce-api";
import { R } from "../../lib/routes";
import { can } from "../../lib/session";
import { useToast } from "../../lib/toast";
import { FOCUS } from "../PanelUi";
import { ChatFrame, useBack } from "../tg/ChatFrame";
import { ChannelAvatar, dayLabel, DayMark } from "../tg/tg-ui";
import { Composer } from "./Composer";
import { ConfirmSheet } from "./ConfirmSheet";
import { ExtrasSheet, type ExtrasView } from "./ExtrasSheet";
import { Post } from "./Post";
import { PostSheet } from "./PostSheet";
import { TargetSheet } from "./TargetSheet";
import { useDraft, type Draft } from "./useDraft";
import { useTarget } from "./useTarget";

/** Oxirgi shuncha eʼlonning rasmi oʻzi yuklanadi, eskisiniki eʼlon ochilganda */
const PHOTOS = 20;
type Open = { is: "target" } | { is: "extras"; view: ExtrasView } | { is: "confirm"; timed: boolean } | null;
const by = (key: "sentAt" | "scheduledAt") => (a: AnnounceRow, b: AnnounceRow) => (a[key] ?? "").localeCompare(b[key] ?? "");

/** «Eʼlonlar» kanali: yuborilganlar pufakcha boʻlib turadi, pastda «Kimga» va yozish joyi */
export function Channel() {
  const { id } = useParams();
  const editing = !!useMatch(R.announcementEdit(":id"));
  const list = useAnnouncements();
  const target = useTarget();
  const draft = useDraft(target);
  const [open, setOpen] = useState<Open>(null);
  const [formatting, setFormatting] = useState(false);
  const closePost = useBack(R.announcements);
  const openDraft = useOpenDraft(draft);
  useEditRoute(editing ? id : undefined, openDraft);
  const drafts = (list.data ?? []).filter((a) => a.status === "DRAFT" && a.id !== draft.f.id);
  const close = () => setOpen(null);
  const { count } = target;
  return (
    <>
      <ChatFrame
        back={can("PARENTS") ? R.messages : R.more}
        avatar={<ChannelAvatar size={38} />}
        title="Eʼlonlar"
        sub={target.empty ? "Kimga yuborilishini tanlang" : count === undefined ? "" : `${count} kishi oladi`}
        sent={draft.sent}
        top={
          drafts.length > 0 && (
            <button
              type="button"
              onClick={() => setOpen({ is: "extras", view: "drafts" })}
              className={cx("min-h-[40px] flex-none border-b border-ds-line px-4 text-left text-[14px] text-ds-brand-ink", FOCUS)}
            >
              Qoralamalar: {drafts.length}
            </button>
          )
        }
        footer={
          <Composer
            draft={draft}
            target={target}
            formatting={formatting}
            onFormatting={setFormatting}
            onTarget={() => setOpen({ is: "target" })}
            onExtras={(view) => setOpen({ is: "extras", view })}
            onSend={() => setOpen({ is: "confirm", timed: false })}
          />
        }
      >
        {list.isPending && <Hint>Yuklanmoqda…</Hint>}
        {list.isError && !list.data && <Hint>{errMsg(list.error)}</Hint>}
        {list.data && <Posts rows={list.data} />}
      </ChatFrame>
      {open?.is === "target" && <TargetSheet target={target} onClose={close} />}
      {open?.is === "extras" && (
        <ExtrasSheet
          draft={draft}
          drafts={drafts}
          view={open.view}
          onFormat={() => setFormatting(true)}
          onTime={() => setOpen(target.empty ? { is: "target" } : { is: "confirm", timed: true })}
          onOpenDraft={(d) => {
            close();
            void openDraft(d);
          }}
          onClose={close}
        />
      )}
      {open?.is === "confirm" && <ConfirmSheet draft={draft} target={target} timed={open.timed} onClose={close} />}
      {id && !editing && (
        <PostSheet
          key={id}
          id={id}
          onEdit={(d) => {
            closePost();
            void openDraft(d);
          }}
          onClose={closePost}
        />
      )}
    </>
  );
}

const Hint = ({ children }: { children: string }) => <p className="p-6 text-center text-[14px] text-ds-ink2">{children}</p>;

/** Yuborilganlar vaqt tartibida, pastida kelajakda ketadiganlari */
function Posts({ rows }: { rows: AnnounceRow[] }) {
  const sent = rows.filter((a) => a.status === "SENT").sort(by("sentAt"));
  const planned = rows.filter((a) => a.status === "SCHEDULED").sort(by("scheduledAt"));
  const leaving = planned.filter(isLeaving);
  const later = planned.filter((a) => !isLeaving(a));
  if (!sent.length && !planned.length) return <Hint>Hali eʼlon yoʻq. Pastda yozing: bot har kimning Telegramʼiga yetkazadi.</Hint>;
  return (
    <>
      {sent.map((a, i) => {
        const day = dayLabel(a.sentAt ?? a.createdAt);
        const prev = sent[i - 1];
        return (
          <Fragment key={a.id}>
            {(!prev || dayLabel(prev.sentAt ?? prev.createdAt) !== day) && <DayMark>{day}</DayMark>}
            <Post a={a} photo={i >= sent.length - PHOTOS} />
          </Fragment>
        );
      })}
      {leaving.map((a) => (
        <Post key={a.id} a={a} photo />
      ))}
      {later.length > 0 && <DayMark>Rejalashtirilgan</DayMark>}
      {later.map((a) => (
        <Post key={a.id} a={a} photo />
      ))}
    </>
  );
}

/** Qoralama, nusxa yoki rejalashtirilgan eʼlonni yozish joyiga oladi. Yuborilgani tahrirlanmaydi: false */
function useOpenDraft(draft: Draft) {
  const toast = useToast();
  return async (id: string): Promise<boolean> => {
    try {
      const a = await announceApi.get(id);
      if (a.status === "SENT") return false;
      await draft.load(a);
    } catch (e) {
      toast(errMsg(e), "error");
    }
    return true;
  };
}

/** `/elonlar/:id/tahrir` (eski havolalar): eʼlonni ochib, kanal manziliga qaytadi. Yuborilgan boʻlsa hisoboti ochiladi */
function useEditRoute(id: string | undefined, openDraft: (id: string) => Promise<boolean>) {
  const navigate = useNavigate();
  const started = useRef<string>();
  useEffect(() => {
    if (!id || started.current === id) return;
    started.current = id;
    void openDraft(id).then((ok) => navigate(ok ? R.announcements : R.announcement(id), { replace: true }));
  }, [id, navigate, openDraft]);
}
