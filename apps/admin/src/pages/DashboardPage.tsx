import { formatDay, lessonTitle, minutesToClock, todayAdvice, type AdminToday, type AdminTodayLesson } from "@onatili/shared";
import { Button, Card, CardHead, Hero, List, Note, Page, PageHead, Tag, TextLink } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck } from "lucide-react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useAdvice, useReconcileAdvice } from "../components/Advisor";
import { LinkRow } from "../components/LinkRow";
import { api, errMsg } from "../lib/api";
import { R } from "../lib/routes";
import { can } from "../lib/session";
import { useAdminToday } from "../lib/today-api";
import { PANEL_PAGE } from "./more/MorePage";

const attendanceTo = (groupId: string, date?: string) => `${R.attendance}?group=${groupId}${date ? `&date=${date}` : ""}`;

/** «Bugun» (panel-01, panel-02): keyingi dars, kutayotgan ishlar son bilan, bugungi darslar. Har son oʻz ruxsati bilan */
export function DashboardPage() {
  const today = useAdminToday();
  if (today.isPending)
    return (
      <Page className={PANEL_PAGE}>
        <PageHead title="Bugun" />
      </Page>
    );
  if (today.isError)
    return (
      <Page className={PANEL_PAGE}>
        <PageHead title="Bugun" />
        <Note tone="bad">{errMsg(today.error)}</Note>
      </Page>
    );
  const x = today.data;
  const gradedToday = can("ESSAYS") ? x.mine.gradedToday : 0;
  return (
    <Page className={PANEL_PAGE}>
      <PageHead
        title="Bugun"
        sub={formatDay(x.date, { weekday: true })}
        right={gradedToday > 0 ? <Tag tone="mute">Bugun baholandi: {gradedToday}</Tag> : undefined}
      />
      {/* Telefonda bitta ustun: ishlar, darslar, tavsiya. Kompyuterda darslar oʻng ustunda */}
      <div className="grid gap-3 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] md:grid-rows-[auto_1fr] md:items-start md:gap-4">
        <div className="flex min-w-0 flex-col gap-3 md:gap-4">
          {can("GROUPS") && <NextLesson x={x} />}
          {can("GROUPS") && x.missed.length > 0 && <Missed missed={x.missed} />}
          <Waiting x={x} />
        </div>
        {can("GROUPS") && (
          <div className="min-w-0 md:col-start-2 md:row-span-2 md:row-start-1">
            <Lessons lessons={x.lessons} />
          </div>
        )}
        {can("STATS") && <AdvisorBlock />}
      </div>
    </Page>
  );
}

function NextLesson({ x }: { x: AdminToday }) {
  const navigate = useNavigate();
  const next = x.lessons.find((l) => l.groupId === x.nextLessonGroupId);
  if (!next) {
    return (
      <Hero>
        <p className="text-ds-sm opacity-80">{x.lessons.length ? "Bugungi darslar tugadi" : "Bugun dars yoʻq"}</p>
        <p className="font-ds-serif text-[22px] font-semibold leading-tight">{x.lessons.length ? "Davomat hammasida olingan" : "Jadvalda bugun dars yoʻq"}</p>
      </Hero>
    );
  }
  const now = next.state === "NOW";
  return (
    <Hero>
      <p className="text-ds-sm opacity-80">
        {now ? "Dars boshlangan, davomat olinmagan" : next.startMin == null ? "Keyingi dars" : `Keyingi dars ${minutesToClock(next.startMin)} da`}
      </p>
      <p className="font-ds-serif text-[24px] font-semibold leading-tight">
        {lessonTitle(next)}, {next.students} oʻquvchi
      </p>
      <Button full onClick={() => navigate(attendanceTo(next.groupId))}>
        <CalendarCheck size={20} aria-hidden="true" />
        Davomatni ochish
      </Button>
    </Hero>
  );
}

function Missed({ missed }: { missed: AdminToday["missed"] }) {
  const navigate = useNavigate();
  return (
    <Note tone="warn">
      <p className="font-semibold">Davomati olinmay qolgan darslar: {missed.length} ta</p>
      <ul className="mt-1 space-y-0.5">
        {missed.slice(0, 3).map((m) => (
          <li key={m.groupId + m.date}>
            <TextLink href={attendanceTo(m.groupId, m.date)} onClick={(e) => (e.preventDefault(), navigate(attendanceTo(m.groupId, m.date)))}>
              {m.name}, {formatDay(m.date)}
            </TextLink>
          </li>
        ))}
      </ul>
    </Note>
  );
}

interface Todo {
  key: string;
  count: number;
  title: string;
  sub: string;
  to: string;
  pen?: boolean;
}

function todoList(t: AdminToday["todo"]): Todo[] {
  const list: Todo[] = [];
  if (t.grading) list.push({ key: "grading", count: t.grading, title: "Esse baholanmagan", sub: "Navbatni ochish", to: R.grading, pen: true });
  if (t.overduePayments?.count) {
    const o = t.overduePayments;
    list.push({ key: "overdue", count: o.count, title: "Toʻlov kechikkan", sub: `Eng uzogʻi ${o.maxDays} kun`, to: R.payments, pen: true });
  }
  if (t.receipts)
    list.push({ key: "receipts", count: t.receipts, title: "Chek tasdiq kutmoqda", sub: "Toʻlov cheklari", to: `${R.payments}?tab=PENDING`, pen: true });
  const fresh = (t.newStudents ?? 0) + (t.parentRequests ?? 0);
  if (fresh) {
    const parts = [t.newStudents ? `${t.newStudents} oʻquvchi` : "", t.parentRequests ? `${t.parentRequests} ota-ona soʻrovi` : ""].filter(Boolean);
    list.push({ key: "new", count: fresh, title: "Yangi kirganlar", sub: parts.join(", "), to: R.students });
  }
  if (t.waitingMessages)
    list.push({ key: "messages", count: t.waitingMessages, title: "Xabar javob kutmoqda", sub: "Ota-onalardan va oʻquvchilardan", to: R.messages });
  return list;
}

const bubble = (n: number, pen?: boolean): ReactNode => (
  <span
    className={`grid h-[38px] min-w-[38px] place-items-center rounded-full px-1 font-ds-serif font-semibold ${n > 99 ? "text-[16px]" : "text-[18px]"} ${pen ? "bg-ds-pen-soft text-ds-pen" : "bg-ds-soft text-ds-brand-ink"}`}
  >
    {n}
  </span>
);

/** Video xatosi: faqat kontent bilan ishlaydigan xodimga (eski «Bugun»dagi ogohlantirish yoʻqolmasin) */
function useVideoFailures() {
  return useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard, enabled: can("CONTENT"), refetchInterval: 60_000 }).data?.videos.failed ?? 0;
}

function Waiting({ x }: { x: AdminToday }) {
  const items = todoList(x.todo);
  const videos = useVideoFailures();
  return (
    <Card flush>
      <div className="px-4 pt-4">
        <CardHead title="Kutayotgan ishlar" />
      </div>
      {items.length === 0 && videos === 0 ? (
        <p className="px-4 pb-4 text-ds-ink2">Hozir kutayotgan ish yoʻq.</p>
      ) : (
        <List>
          {items.map((it) => (
            <LinkRow key={it.key} to={it.to} icon={bubble(it.count, it.pen)} title={it.title} sub={it.sub} />
          ))}
          {videos > 0 && <LinkRow to={R.content} icon={bubble(videos, true)} title="Video yuklanmadi" sub="Darslar va testlarda qayta yuklang" />}
        </List>
      )}
    </Card>
  );
}

function Lessons({ lessons }: { lessons: AdminTodayLesson[] }) {
  return (
    <Card flush>
      <div className="px-4 pt-4">
        <CardHead title="Bugungi darslar" />
      </div>
      {lessons.length === 0 ? (
        <p className="px-4 pb-4 text-ds-ink2">Bugun jadvalda dars yoʻq.</p>
      ) : (
        <List>
          {lessons.map((l) => (
            <LinkRow key={l.groupId} to={attendanceTo(l.groupId)} title={lessonTitle(l)} sub={`${l.students} oʻquvchi`} value={<LessonTag l={l} />} />
          ))}
        </List>
      )}
    </Card>
  );
}

function LessonTag({ l }: { l: AdminTodayLesson }) {
  if (l.state === "DONE") return <Tag>Olindi, {l.present} keldi</Tag>;
  if (l.state === "NOW") return <Tag tone="warn">Belgilanmagan</Tag>;
  return <Tag tone="mute">{l.startMin == null ? "Keyin" : `${minutesToClock(l.startMin)} da`}</Tag>;
}

/** Qisqa matn 360px dan boshlab bir qatorga sigʻadi; torroq ekranda yoki uzun guruh nomida ikkinchi qatorga oʻtadi */
const line = (text: string) => <span className="line-clamp-2">{text}</span>;

/** «Yordamchi tavsiyasi»: eng muhim 3 ta, har biri bitta qator. Toʻliq matni va yashirish «Hammasi»da (Maslahatlar) */
function AdvisorBlock() {
  const q = useQuery({ queryKey: ["advisor"], queryFn: api.advisor, staleTime: 5 * 60_000 });
  useReconcileAdvice(q.data?.advice, "platform");
  const { shown } = useAdvice(todayAdvice(q.data?.advice ?? []), "platform");
  if (!shown.length) return null;
  return (
    <Card flush className="md:col-start-1">
      <div className="px-4 pt-4">
        <CardHead title="Yordamchi tavsiyasi" right={<LinkText to={R.advisor} />} />
      </div>
      <List>
        {shown.slice(0, 3).map((a) => (
          <LinkRow key={a.key} to={a.action?.to ?? R.advisor} title={line(a.short?.title ?? a.title)} sub={line(a.short?.sub ?? a.why)} />
        ))}
      </List>
    </Card>
  );
}

function LinkText({ to }: { to: string }) {
  const navigate = useNavigate();
  return (
    <TextLink href={to} onClick={(e) => (e.preventDefault(), navigate(to))}>
      Hammasi
    </TextLink>
  );
}
