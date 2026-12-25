import { lessonLock, testLock, type LessonSummary, type LockReason, type Me, type TestSummary } from "@onatili/shared";
import { Card, CardHead, cx, List, Row } from "@onatili/ui";
import { Check, ListChecks, Lock, Play, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { formatDuration } from "../../lib/hooks";

const WHY: Record<LockReason, string> = {
  subscription: "Yopiq, obuna kerak",
  closed: "Yopiq, ustozga yozing",
  trial: "Sinov rejimida yopiq",
};

function Mark({ Icon, done }: { Icon: LucideIcon; done?: boolean }) {
  return (
    <span className={cx("grid size-9 place-items-center rounded-full", done ? "bg-ds-brand text-white" : "bg-ds-soft text-ds-brand-ink")}>
      <Icon size={18} strokeWidth={done ? 2.6 : 2.1} aria-hidden="true" />
    </span>
  );
}

const join = (parts: (string | null | false | undefined)[]) => parts.filter(Boolean).join(", ") || undefined;

export function LessonRow({ lesson: l, me, onOpen }: { lesson: LessonSummary; me: Me; onOpen: () => void }) {
  const lock = lessonLock(me, l);
  const sub = lock ? WHY[lock] : join([l.completed ? "Koʻrilgan" : l.isFree && "Bepul dars", formatDuration(l.durationSec)]);
  return <Row icon={<Mark Icon={lock ? Lock : l.completed ? Check : Play} done={l.completed && !lock} />} title={l.title} sub={sub} chevron onClick={onOpen} />;
}

/** `title` va `about`: qayerda turganiga qarab ("Mavzu testi" yoki mavzu nomi; "4 savol" yoki "Matn va 4 savol") */
export function TestRow(p: { test: TestSummary; me: Me; title: string; about?: string; Icon?: LucideIcon; onOpen: () => void }) {
  const { test: t, me, Icon = ListChecks } = p;
  const lock = testLock(me, t);
  const about = p.about ?? `${t.questionCount} savol`;
  const sub = lock
    ? WHY[lock]
    : join([about, t.inProgressAttemptId ? "davom ettirish" : formatDuration(t.timeLimitSec), t.isDraft && "qoralama (faqat siz koʻrasiz)"]);
  return (
    <Row
      icon={<Mark Icon={lock ? Lock : Icon} />}
      title={p.title}
      sub={sub}
      value={!lock && t.bestPercent !== null ? `${t.bestPercent}%` : undefined}
      chevron
      onClick={p.onOpen}
    />
  );
}

export function Group({ title, testId, children }: { title: string; testId?: string; children: ReactNode }) {
  return (
    <Card flush data-testid={testId}>
      <CardHead title={title} className="!mb-0 px-4 pb-1 pt-4" />
      <List>{children}</List>
    </Card>
  );
}
