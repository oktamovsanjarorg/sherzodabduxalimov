import { useQuery } from "@tanstack/react-query";
import { BookOpen, CalendarCheck, ChevronRight, ClipboardList, LibraryBig, PenLine, UserPlus, Users, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { AdviceList, useReconcileAdvice } from "../components/Advisor";
import { TodoList } from "../components/TodoList";
import { LogoLoader } from "@onatili/ui/loader";
import { api, errMsg } from "../lib/api";
import { can } from "../lib/session";
import { useReconcileDismissed } from "../lib/dismiss";
import { COUNT_KEYS, todoCounts, todoItems } from "../lib/todo";

const WEEKDAYS = ["yakshanba", "dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba"];
const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
/** «Payshanba, 4-dekabr» */
const today = (d = new Date()) => `${WEEKDAYS[d.getDay()]}, ${d.getDate()}-${MONTHS[d.getMonth()]}`;

export function DashboardPage() {
  const d = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard, refetchInterval: 30_000 });
  useReconcileDismissed(d.data && todoCounts(d.data), (k) => COUNT_KEYS.has(k));

  if (d.isPending) return <LogoLoader small className="py-24" />;
  if (d.isError) return <p className="text-sm text-red-600">{errMsg(d.error)}</p>;
  const x = d.data;
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight sm:text-[32px]">Bugun</h1>
        <p className="mt-0.5 text-[15px] text-ink-3 first-letter:uppercase">{today()}</p>
      </div>

      {/* Bugun nima qilish kerak */}
      <TodoList items={todoItems(x, can)} />

      {/* Yordamchi: eng muhim tavsiyalar (to'liq ro'yxat /advisor da) */}
      {can("STATS") && <AdvisorTeaser />}

      {/* Tezkor amallar: prod'da eng ko'p qilinadigan ishlar (AuditLog) */}
      {(can("STUDENTS") || can("GROUPS") || can("PAYMENTS") || can("ESSAYS")) && (
        <section>
          <h2 className="section-title mb-3 px-1">Tezkor amallar</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {can("STUDENTS") && <Quick to="/students?add=1" Icon={UserPlus} label="Oʻquvchi qoʻshish" />}
            {can("GROUPS") && <Quick to="/attendance" Icon={CalendarCheck} label="Davomat" />}
            {can("PAYMENTS") && <Quick to="/payments" Icon={Wallet} label="Pul toʻladi" />}
            {can("ESSAYS") && <Quick to="/essays?tab=group" Icon={PenLine} label="Guruh essesi" />}
          </div>
        </section>
      )}

      {/* Ko'rsatkichlar */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="section-title px-1">Koʻrsatkichlar</h2>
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
            label="Oʻquvchi"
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
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface-3 text-brand">
        <Icon size={18} />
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
