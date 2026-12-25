import { STAFF_ROLES } from "@onatili/shared";
import { Chips, EmptyState, ErrorState, PageHead, Skeleton } from "@onatili/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChatBubble, dayTitle } from "../components/ChatBubble";
import { ChatComposer } from "../components/ChatComposer";
import { InnerPage } from "../components/InnerPage";
import { api } from "../lib/api";
import { useStaffView } from "../lib/staffView";
import { useStickToEnd } from "../lib/useStickToEnd";
import { useAuth } from "../store/auth";

/** Birinchi marta ochganda: oʻquvchi va ota-onaga alohida matn va tayyor boshlanish (bosilsa, yozish joyiga tushadi) */
const FIRST = {
  student: {
    text: "Darsga oid savolingizni shu yerga yozing, ustoz oʻqib javob beradi. Rasm yoki ovozli xabarni botga yuborsangiz ham boʻladi.",
    starts: [
      { value: "Bugun darsga kela olmayman, ", label: "Darsga kela olmayman" },
      { value: "Toʻlov haqida: ", label: "Toʻlov haqida" },
      { value: "Natijam haqida: ", label: "Natijam haqida" },
    ],
  },
  parent: {
    text: "Dars, toʻlov yoki farzandingiz haqida yozing, ustoz oʻqib javob beradi. Rasm yoki ovozli xabarni botga yuborsangiz ham boʻladi.",
    starts: [
      { value: "Farzandim bugun darsga kela olmaydi, ", label: "Darsga kela olmaydi" },
      { value: "Toʻlov haqida: ", label: "Toʻlov haqida" },
      { value: "Farzandim natijasi haqida: ", label: "Natijasi haqida" },
    ],
  },
} as const;

/** Xodim ikkala koʻrinishni ham ocha oladi: unda tanlangan koʻrinish hal qiladi */
function useAudience(): keyof typeof FIRST {
  const role = useAuth((s) => s.user?.role);
  const view = useStaffView((s) => s.view);
  return role === "PARENT" || (role && STAFF_ROLES.includes(role) && view === "parent") ? "parent" : "student";
}

/** Ustoz bilan yozishma: ota-ona va oʻquvchi. Botga yozilgani ham, shu yerdan yozilgani ham bir joyda */
export function ChatPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const first = FIRST[useAudience()];
  const chat = useQuery({ queryKey: ["my-chat"], queryFn: api.myChat, refetchInterval: 15_000 });
  const [text, setText] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const { box, follow, toEnd } = useStickToEnd<HTMLDivElement>();
  const send = useMutation({
    mutationFn: () => api.sendChat(text),
    onSuccess: (d) => {
      qc.setQueryData(["my-chat"], d);
      setText("");
      toEnd();
    },
  });
  const msgs = chat.data?.messages ?? [];

  return (
    <InnerPage
      back={() => navigate(-1)}
      testId="chat-page"
      foot={
        <ChatComposer
          field={field}
          text={text}
          onText={setText}
          onSend={() => send.mutate()}
          onFocus={toEnd}
          onResize={follow}
          sending={send.isPending}
          error={send.isError ? send.error.message : null}
        />
      }
    >
      <PageHead title="Ustozga yozish" sub="Javob shu yerda va botda chiqadi" />
      <div ref={box} className="flex flex-1 flex-col justify-end gap-2" data-testid="chat-messages">
        {chat.isPending && <Skeleton className="h-24" />}
        {chat.isError && !chat.data && <ErrorState text="Internetni tekshirib, qayta urinib koʻring." onRetry={() => void chat.refetch()} />}
        {chat.data && msgs.length === 0 && (
          <>
            <EmptyState title="Ustozga savolingiz bormi?" text={first.text} />
            <Chips
              label="Nima haqida"
              className="flex-wrap justify-center"
              options={first.starts}
              value={text as (typeof first.starts)[number]["value"]}
              onChange={(start) => {
                setText(start);
                field.current?.focus();
              }}
            />
          </>
        )}
        {msgs.map((m, i) => {
          const day = dayTitle(m.createdAt);
          const prev = msgs[i - 1];
          return (
            <Fragment key={m.id}>
              {(!prev || dayTitle(prev.createdAt) !== day) && <p className="py-1.5 text-center text-ds-xs text-ds-ink2">{day}</p>}
              <ChatBubble m={m} />
            </Fragment>
          );
        })}
      </div>
    </InnerPage>
  );
}
