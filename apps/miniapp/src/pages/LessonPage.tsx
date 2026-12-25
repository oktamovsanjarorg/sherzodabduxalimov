import { lockInfo, lockOfCode, type LessonDetail, type Me } from "@onatili/shared";
import { Button, Card, EmptyState, ErrorState, List, PageHead, Row, Skeleton, Tag } from "@onatili/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, FileDown, Loader2 } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { InnerPage, PageFoot } from "../components/InnerPage";
import { Markdown } from "../components/Markdown";
import { ProtectedPlayer, exitPlayerFullscreen } from "../components/ProtectedPlayer";
import { VideoPlayer } from "../components/VideoPlayer";
import { ApiError, api } from "../lib/api";
import { R } from "../lib/routes";
import { haptic, hapticResult, openExternal } from "../lib/telegram";
import { useAuth } from "../store/auth";
import { LockedInfo } from "./practice/LockedInfo";
import { Group, TestRow } from "./practice/rows";
import { useOpenTest } from "./practice/useOpenTest";

/** Dars ichki sahifasi: video, konspekt, fayllar va shu mavzuning testi. Pastda bitta asosiy ish */
export function LessonPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const me = useAuth((s) => s.user);
  const lesson = useQuery({
    queryKey: ["lesson", id],
    queryFn: async () => {
      const l = await api.lesson(id);
      // Ochilgan dars roʻyxat tepasida "Davom ettirish" boʻlib chiqsin
      void qc.invalidateQueries({ queryKey: ["courses"] });
      return l;
    },
    retry: false,
  });
  if (!me) return null;
  return (
    <InnerPage
      // Video toʻliq ekranda boʻlsa, "Orqaga" avval undan chiqaradi
      back={() => {
        if (!exitPlayerFullscreen()) navigate(R.practice);
      }}
      backLabel="Mashq"
      testId="lesson"
    >
      {lesson.isPending && (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Yuklanmoqda">
          <Skeleton className="h-7 w-2/3" />
          <Skeleton className="aspect-video !h-auto w-full" />
          <Skeleton className="h-32" />
        </div>
      )}
      {lesson.isError && !lesson.data && <LessonError error={lesson.error} me={me} onRetry={() => void lesson.refetch()} />}
      {lesson.data && <LessonView key={id} lesson={lesson.data} me={me} />}
    </InnerPage>
  );
}

function LessonError({ error, me, onRetry }: { error: Error; me: Me; onRetry: () => void }) {
  const navigate = useNavigate();
  const reason = error instanceof ApiError ? lockOfCode(me, error.code) : null;
  if (reason) {
    const info = lockInfo(me, reason, "dars");
    return (
      <>
        <PageHead title={info.title} />
        <Card className="flex flex-col gap-3">
          <LockedInfo info={info} />
        </Card>
      </>
    );
  }
  if (error instanceof ApiError && error.status === 404)
    return (
      <Card>
        <EmptyState
          title="Dars topilmadi"
          text="Ustoz uni yopgan yoki oʻchirgan boʻlishi mumkin."
          action={
            <Button variant="sec" onClick={() => navigate(R.practice)}>
              Mashqqa qaytish
            </Button>
          }
        />
      </Card>
    );
  return <ErrorState text="Internetni tekshirib, qayta urinib koʻring." onRetry={onRetry} />;
}

function LessonVideo({ lesson: l }: { lesson: LessonDetail }) {
  const qc = useQueryClient();
  if (l.video?.status === "READY" && l.video.hlsUrl)
    // Token muddati (3 soat) tugasa: darsni qayta yuklab yangi token olamiz
    return <ProtectedPlayer src={l.video.hlsUrl} onExpired={() => void qc.invalidateQueries({ queryKey: ["lesson", l.id] })} />;
  if (l.video?.status === "PROCESSING")
    return (
      <Card className="flex aspect-video flex-col items-center justify-center gap-2 text-center">
        <Loader2 size={30} className="animate-spin text-ds-brand-ink" aria-hidden="true" />
        <p className="text-ds-sm text-ds-ink2">Video tayyorlanmoqda, birozdan keyin oching</p>
      </Card>
    );
  return l.videoUrl ? <VideoPlayer url={l.videoUrl} /> : null;
}

function LessonView({ lesson: l, me }: { lesson: LessonDetail; me: Me }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const test = useOpenTest(me);
  const complete = useMutation({
    mutationFn: () => api.completeLesson(l.id),
    onSuccess: () => {
      hapticResult("success");
      for (const key of [["lesson", l.id], ["courses"], ["stats"]]) void qc.invalidateQueries({ queryKey: key });
    },
  });
  const next = l.nextLessonId;
  const goNext = () => {
    haptic();
    if (next) navigate(R.lesson(next), { replace: true });
  };
  return (
    <>
      <PageHead title={l.title} sub={l.topicTitle} right={l.completed ? <Tag>Koʻrilgan</Tag> : undefined} />
      <LessonVideo lesson={l} />
      {l.content && (
        <Card className="break-words">
          <Markdown text={l.content} />
        </Card>
      )}
      {l.attachments.length > 0 && (
        <Card flush>
          <List>
            {l.attachments.map((a) => (
              <Row key={a.url} icon={<FileDown size={20} aria-hidden="true" />} title={a.name} chevron onClick={() => openExternal(a.url)} />
            ))}
          </List>
        </Card>
      )}
      {l.topicTests.length > 0 && (
        <Group title="Shu mavzuni sinab koʻring" testId="lesson-tests">
          {l.topicTests.map((t) => (
            <TestRow key={t.id} test={t} me={me} title={l.topicTests.length === 1 ? "Mavzu testi" : t.title} onOpen={() => test.open(t)} />
          ))}
        </Group>
      )}
      {complete.isError && <ErrorState title="Saqlanmadi" text="Internetni tekshirib, qayta bosing." />}
      {next && !l.completed && (
        <Button full variant="sec" className="!bg-ds-paper" onClick={goNext}>
          Keyingi dars <ArrowRight size={18} aria-hidden="true" />
        </Button>
      )}
      {!l.completed ? (
        <PageFoot>
          <Button full disabled={complete.isPending} onClick={() => complete.mutate()}>
            <Check size={19} aria-hidden="true" /> Darsni koʻrib boʻldim
          </Button>
        </PageFoot>
      ) : next ? (
        <PageFoot>
          <Button full onClick={goNext}>
            Keyingi dars <ArrowRight size={18} aria-hidden="true" />
          </Button>
        </PageFoot>
      ) : null}
      {test.sheet}
    </>
  );
}
