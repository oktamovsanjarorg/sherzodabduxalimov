import { cx, IconButton } from "@onatili/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Phone, UserRound } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { errMsg } from "../../lib/api";
import { chatApi } from "../../lib/chat-api";
import { R } from "../../lib/routes";
import { useToast } from "../../lib/toast";
import { FOCUS } from "../PanelUi";
import { ChatFrame } from "./ChatFrame";
import { TgMessages } from "./TgMessages";
import { TgAvatar } from "./tg-ui";
import { Writer } from "./Writer";

const Hint = ({ children, bad }: { children: string; bad?: boolean }) => (
  <p className={cx("p-6 text-center text-[14px]", bad ? "text-ds-pen" : "text-ds-ink2")}>{children}</p>
);

/** Bitta odam bilan suhbat (Telegram kabi). Ustoz yozgani bot orqali egasiga boradi */
export function TgChatView({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [sent, setSent] = useState(0);
  const q = useQuery({ queryKey: ["chat", userId], queryFn: () => chatApi.thread(userId), refetchInterval: 8_000 });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["chat", "list"] });
    void qc.invalidateQueries({ queryKey: ["dashboard"] });
    void qc.invalidateQueries({ queryKey: ["admin-today"] });
  };
  const send = useMutation({
    mutationFn: () => chatApi.reply(userId, text),
    onSuccess: (d) => {
      qc.setQueryData(["chat", userId], d);
      setText("");
      setSent((n) => n + 1);
      refresh();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const done = useMutation({ mutationFn: () => chatApi.handled(userId), onSuccess: refresh, onError: (e) => toast(errMsg(e), "error") });

  const t = q.data;
  const u = t?.user;
  const waiting = t?.messages.filter((m) => m.via !== "system" && m.via !== "event").at(-1)?.direction === "IN" && !done.isSuccess;
  const student = u?.students[0];
  const sub = !u
    ? ""
    : u.role === "PARENT"
      ? `ota-ona · ${u.students.map((s) => s.name).join(", ") || "farzand ulanmagan"}`
      : (student?.groupName ?? "oʻquvchi");

  return (
    <ChatFrame
      back={R.messages}
      avatar={u && <TgAvatar id={u.id} name={u.name} size={38} />}
      title={u?.name ?? "…"}
      sub={sub}
      onTitle={student && (() => navigate(R.student(student.studentId)))}
      sent={sent}
      actions={
        <>
          {waiting && (
            <button
              type="button"
              onClick={() => done.mutate()}
              disabled={done.isPending}
              aria-label="Javob shart emas"
              title="Javob shart emas"
              className={cx("flex h-11 flex-none items-center gap-1 rounded-ds-ctl px-2.5 text-[14px] font-semibold text-ds-brand-ink", FOCUS)}
            >
              <Check size={20} aria-hidden="true" /> <span className="hidden xl:inline">Javob shart emas</span>
            </button>
          )}
          {u?.phone && (
            <a
              href={`tel:${u.phone}`}
              data-button
              aria-label="Qoʻngʻiroq"
              title={u.phone}
              className={cx("grid size-11 flex-none place-items-center rounded-ds-ctl text-ds-brand-ink", FOCUS)}
            >
              <Phone size={20} aria-hidden="true" />
            </a>
          )}
          {student && (
            <IconButton
              className="max-[359px]:hidden"
              label="Oʻquvchi sahifasi"
              title="Oʻquvchi sahifasi"
              onClick={() => navigate(R.student(student.studentId))}
            >
              <UserRound size={20} aria-hidden="true" />
            </IconButton>
          )}
        </>
      }
      footer={
        u && !u.reachable ? (
          <p className="px-2 py-2.5 text-center text-[14px] text-ds-ink2">Bu odam botga kirmagan: xabar yetib bormaydi.</p>
        ) : (
          <Writer
            value={text}
            onChange={setText}
            onSend={() => send.mutate()}
            label="Xabar"
            maxLength={3000}
            ready={!!u && !!text.trim()}
            busy={send.isPending}
            enterSends
          />
        )
      }
    >
      {q.isPending && <Hint>Yuklanmoqda…</Hint>}
      {q.isError && !t && <Hint bad>{errMsg(q.error)}</Hint>}
      {t && !t.messages.length && <Hint>Hali hech narsa yoʻq. Birinchi boʻlib yozing.</Hint>}
      {t && <TgMessages messages={t.messages} />}
    </ChatFrame>
  );
}
