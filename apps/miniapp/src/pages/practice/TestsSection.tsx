import { pickMock, splitTopicTests, testLock, type Me, type TestSummary } from "@onatili/shared";
import { ScrollText } from "lucide-react";
import { PracticeHero } from "./PracticeHero";
import { Group, TestRow } from "./rows";
import type { SectionProps } from "./sections";
import { useOpenTest } from "./useOpenTest";

function heroText(me: Me, t: TestSummary) {
  if (testLock(me, t)) return { sub: "Milliy sertifikat, hozir yopiq", button: "Qanday ochiladi", locked: true };
  if (t.inProgressAttemptId) return { sub: "Boshlangan sinov", button: "Davom ettirish" };
  if (t.bestPercent !== null) return { sub: `Milliy sertifikat, eng yaxshi natijangiz ${t.bestPercent}%`, button: "Qayta ishlash" };
  return { sub: t.isDraft ? "Qoralama (faqat siz koʻrasiz)" : "Milliy sertifikat", button: "Sinovni boshlash" };
}

/** Darsni koʻrish shart emas: milliy sinov tepada, keyin mavzu testlari va matn ustidagi testlar */
export function TestsSection({ data, me }: SectionProps) {
  const { open, sheet } = useOpenTest(me);
  const main = pickMock(me, data.mocks);
  const rest = data.mocks.filter((t) => t !== main);
  const { topic, passage } = splitTopicTests(data.courses);
  return (
    <>
      {main && <PracticeHero {...heroText(me, main)} title={`${main.title}, ${main.questionCount}\u00a0savol`} onClick={() => open(main)} />}
      {rest.length > 0 && (
        <Group title="Boshqa sinovlar" testId="practice-mocks">
          {rest.map((t) => (
            <TestRow key={t.id} test={t} me={me} title={t.title} onOpen={() => open(t)} />
          ))}
        </Group>
      )}
      {topic.length > 0 && (
        <Group title="Mavzu boʻyicha" testId="practice-topics">
          {topic.map(({ test: t, topicTitle, only }) => (
            <TestRow
              key={t.id}
              test={t}
              me={me}
              title={only ? topicTitle : t.title}
              about={only ? undefined : `${topicTitle}, ${t.questionCount} savol`}
              onOpen={() => open(t)}
            />
          ))}
        </Group>
      )}
      {passage.length > 0 && (
        <Group title="Matn ustida" testId="practice-passages">
          {passage.map(({ test: t }) => (
            <TestRow key={t.id} test={t} me={me} title={t.title} about={`Matn va ${t.questionCount} savol`} Icon={ScrollText} onOpen={() => open(t)} />
          ))}
        </Group>
      )}
      {sheet}
    </>
  );
}
