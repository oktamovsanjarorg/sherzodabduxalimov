import { lessonLock, lockInfo, pickLesson, splitTopicTests, type LessonPick, type LessonSummary, type LockInfo } from "@onatili/shared";
import { Note, Sheet } from "@onatili/ui";
import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { R } from "../../lib/routes";
import { haptic } from "../../lib/telegram";
import { LockedInfo } from "./LockedInfo";
import { PracticeHero } from "./PracticeHero";
import { Group, LessonRow, TestRow } from "./rows";
import type { SectionProps } from "./sections";
import { useOpenTest } from "./useOpenTest";

const HERO: Record<LessonPick["kind"], string> = {
  first: "Birinchi dars",
  resume: "Davom ettirish",
  next: "Keyingi dars",
  locked: "Keyingi dars yopiq",
};

/** Mavzular ostida darslar, oxirida oʻsha mavzuning testi. Darssiz mavzu bu yerda chiqmaydi: testi "Testlar"da */
export function LessonsSection({ data, me }: SectionProps) {
  const navigate = useNavigate();
  const test = useOpenTest(me);
  const [lock, setLock] = useState<LockInfo | null>(null);
  const closeLock = useCallback(() => setLock(null), []);
  const { courses } = data;
  const pick = pickLesson(me, courses);
  const only = new Set(splitTopicTests(courses).topic.flatMap((t) => (t.only ? [t.test.id] : [])));
  const shown = courses.map((c) => ({ ...c, topics: c.topics.filter((t) => t.lessons.length > 0) })).filter((c) => c.topics.length > 0);

  const open = (l: LessonSummary) => {
    haptic();
    const reason = lessonLock(me, l);
    if (reason) setLock(lockInfo(me, reason, "dars"));
    else navigate(R.lesson(l.id));
  };

  return (
    <>
      {pick ? (
        <PracticeHero
          sub={HERO[pick.kind]}
          title={pick.lesson.title}
          button={pick.kind === "locked" ? "Qanday ochiladi" : "Darsni ochish"}
          locked={pick.kind === "locked"}
          onClick={() => open(pick.lesson)}
        />
      ) : (
        <Note tone="ok">Hamma darsni koʻrib boʻldingiz. Istalganini qayta ochishingiz mumkin.</Note>
      )}
      {shown.map((c) => (
        <div key={c.id} className="contents">
          {shown.length > 1 && <h2 className="px-1 pt-2 font-ds-serif text-[20px] font-semibold">{c.title}</h2>}
          {c.topics.map((t) => (
            <Group key={t.id} title={t.title} testId="practice-topic">
              {t.lessons.map((l) => (
                <LessonRow key={l.id} lesson={l} me={me} onOpen={() => open(l)} />
              ))}
              {t.tests.map((x) => (
                <TestRow key={x.id} test={x} me={me} title={only.has(x.id) ? "Mavzu testi" : x.title} onOpen={() => test.open(x)} />
              ))}
            </Group>
          ))}
        </div>
      ))}
      <Sheet open={!!lock} onClose={closeLock} title={lock?.title}>
        {lock && <LockedInfo info={lock} />}
      </Sheet>
      {test.sheet}
    </>
  );
}
