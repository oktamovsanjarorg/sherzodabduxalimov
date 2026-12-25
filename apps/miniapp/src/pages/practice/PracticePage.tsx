import { Card, EmptyState, ErrorState, Hero, Page, PageHead, Segment, Skeleton } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import { haptic } from "../../lib/telegram";
import { useMeSync } from "../../lib/useMeSync";
import { useAuth } from "../../store/auth";
import { SECTIONS } from "./sections";

function Loading() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Yuklanmoqda">
      <Hero>
        <Skeleton className="w-1/3" />
        <Skeleton className="h-[26px] w-3/5" />
        <Skeleton className="mt-1 h-[50px]" />
      </Hero>
      <Card>
        <Skeleton className="w-1/3" />
        <Skeleton className="mt-4 w-4/5" />
        <Skeleton className="mt-4 w-3/5" />
      </Card>
    </div>
  );
}

/** "Mashq" tabi: tepada boʻlimlar (faqat ichida narsa bori), ostida tanlangani. Ochilgan boʻlim boʻsh boʻlsa, borisiga oʻtadi */
export function PracticePage() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const me = useAuth((s) => s.user);
  useMeSync();
  const courses = useQuery({ queryKey: ["courses"], queryFn: api.courses });
  const mocks = useQuery({ queryKey: ["mocks"], queryFn: api.mocks });
  const data = courses.data && mocks.data ? { courses: courses.data, mocks: mocks.data } : null;
  const shown = data ? SECTIONS.filter((s) => s.has(data)) : [];
  const active = shown.find((s) => s.path === pathname);
  const [first] = shown;
  if (!me) return null;
  if (!active && first) return <Navigate to={first.path} replace />;
  const failed = !data && (courses.isError || mocks.isError);
  const retry = () => {
    for (const q of [courses, mocks]) if (!q.data) void q.refetch();
  };

  return (
    <Page className="mx-auto w-full max-w-xl" data-testid="practice">
      <PageHead title="Mashq" />
      {active && shown.length > 1 && (
        <Segment
          label="Mashq boʻlimi"
          options={shown.map((s) => ({ value: s.path, label: s.label }))}
          value={active.path}
          onChange={(to) => {
            haptic();
            navigate(to, { replace: true });
          }}
        />
      )}
      {failed ? <ErrorState text="Internetni tekshirib, qayta urinib koʻring." onRetry={retry} /> : !data && <Loading />}
      {data && !active && (
        <Card>
          <EmptyState title="Hozircha mashq yoʻq" text="Ustoz dars yoki test qoʻshganda shu yerda chiqadi." />
        </Card>
      )}
      {data && active && <active.View data={data} me={me} />}
    </Page>
  );
}
