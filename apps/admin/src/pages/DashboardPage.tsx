import { useQuery } from "@tanstack/react-query";
import { BookOpen, CalendarCheck, ChevronRight, ClipboardList, LibraryBig, Plus, Users } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { AdviceList, useReconcileAdvice } from "../components/Advisor";
import { TodoList } from "../components/TodoList";
import { Spinner } from "../components/ui";
import { api, errMsg } from "../lib/api";
import { can, loadSession } from "../lib/session";
import { todoItems } from "../lib/todo";

const WEEKDAYS = ["yakshanba", "dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba"];
const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
/** «Payshanba, 4-dekabr» */
const today = (d = new Date()) => `${WEEKDAYS[d.getDay()]}, ${d.getDate()}-${MONTHS[d.getMonth()]}`;

export function DashboardPage() {
  const d = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard, refetchInterval: 30_000 });
  const name = loadSession()?.user.firstName ?? "";

  if (d.isPending) return <Spinner className="text-ink-4" />;
  if (d.isError) return <p className="text-sm text-red-600">{errMsg(d.error)}</p>;
  const x = d.data;
  return (
    <div className="space-y-8">
      <div>
        <p className="text-[13px] font-semibold text-ink-4 first-letter:uppercase">{today()}</p>
        <h1 className="mt-0.5 text-[30px] leading-tight sm:text-[34px]">Assalomu alaykum, {name}</h1>
      </div>

      {/* Bugun nima qilish kerak */}
      <TodoList items={todoItems(x, can)} />

      {/* Yordamchi: eng muhim tavsiyalar (to'liq ro'yxat /advisor da) */}
      {can("STATS") && <AdvisorTeaser />}

      {/* Tezkor amallar */}
      {(can("CONTENT") || can("GROUPS")) && (
        <section>
          <h2 className="section-title mb-3 px-1">Tezkor amallar</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {can("CONTENT") && (
              <>
                <Quick to="/content" Icon={Plus} label="Dars qo'shish" />
                <Quick to="/questions" Icon={LibraryBig} label="Savollar banki" />
                <Quick to="/tests/new?type=MOCK" Icon={ClipboardList} label="Mock test" />
              </>
            )}
            {can("GROUPS") && <Quick to="/attendance" Icon={CalendarCheck} label="Davomat" />}
          </div>
        </section>
      )}

      {/* Ko'rsatkichlar */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="section-title px-1">Ko'rsatkichlar</h2>
          {can("STATS") && (
            <Link to="/stats" className="tap flex items-center gap-0.5 text-[15px] font-medium text-brand hover:opacity-70 sm:text-sm">
              Batafsil statistika <ChevronRight size={15} />
            </Link>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat
            Icon={Users}
            value={x.students.total}
            label="O'quvchi"
            hint={x.students.withoutApprovedParent ? `${x.students.withoutApprovedParent} tasida ota-ona tasdiqlanmagan` : "Hammasida ota-ona tasdiqlangan"}
          />
          <Stat
            Icon={BookOpen}
            value={x.content.lessonsPublished}
            label="Nashr qilingan dars"
            hint={x.content.lessonsDraft ? `${x.content.lessonsDraft} ta qoralama` : undefined}
          />
          <Stat Icon={ClipboardList} value={x.content.tests} label="Test" />
          <Stat Icon={LibraryBig} value={x.content.questions} label="Savol" />
        </div>
      </section>
    </div>
  );
}

function Quick({ to, Icon, label }: { to: string; Icon: typeof Users; label: string }) {
  return (
    <Link to={to} className="card-tap flex items-center gap-3 p-3.5 text-[15px] font-semibold sm:text-sm">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-brand text-white shadow-sm">
        <Icon size={18} strokeWidth={2.2} />
      </span>
      {label}
    </Link>
  );
}

function Stat({ Icon, value, label, hint }: { Icon: typeof Users; value: number; label: string; hint?: ReactNode }) {
  return (
    <div className="card p-4">
      <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-3">
        <Icon size={15} className="text-ink-4" /> {label}
      </p>
      <p className="mt-1.5 text-[32px] font-bold leading-none tracking-tight tabular-nums">{value.toLocaleString("ru-RU")}</p>
      {hint && <p className="mt-2 text-[12px] leading-snug text-ink-3">{hint}</p>}
    </div>
  );
}

function AdvisorTeaser() {
  const q = useQuery({ queryKey: ["advisor"], queryFn: api.advisor, staleTime: 5 * 60_000 });
  useReconcileAdvice(q.data?.advice, "platform");
  const top = q.data?.advice.filter((a) => a.level !== "idea") ?? [];
  if (!top.length) return null;
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="section-title px-1">Yordamchi tavsiyasi</h2>
        <Link to="/advisor" className="tap flex items-center gap-0.5 text-[15px] font-medium text-brand hover:opacity-70 sm:text-sm">
          Hammasi <ChevronRight size={15} />
        </Link>
      </div>
      <AdviceList items={top} scope="platform" limit={3} />
    </section>
  );
}
