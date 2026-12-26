import { childPlace, tashkentToday, type ChildView } from "@onatili/shared";
import { Card, ErrorState, PageHead, Skeleton } from "@onatili/ui";
import { AbsenceCard } from "../../components/AbsenceCard";
import { firstName } from "./childText";
import { EssayCard } from "./EssayCard";
import { LessonHero } from "./LessonHero";
import { PaymentCard } from "./PaymentCard";
import { TestsCard } from "./TestsCard";
import { useChild } from "./useChildren";

/**
 * Bitta farzand (maket ilova-14). Ota-ona uchta narsani bilmoqchi: bugun bordimi, qanday oʻqiyapti, toʻlov qachon.
 * Hammasi bitta javobdan (GET /me/children/:id); oxirgi koʻrilgan holat keshdan darhol chiqadi.
 */
export function ChildToday({ child }: { child: ChildView }) {
  const { id, name } = child;
  const q = useChild(id);
  const d = q.data;
  const today = tashkentToday();
  return (
    <>
      <PageHead title={firstName(d?.name ?? name)} sub={childPlace(d ?? child)} />
      {!d && q.isError && <ErrorState text="Internetni tekshirib, qayta urinib koʻring." onRetry={() => void q.refetch()} />}
      {!d && q.isPending && <Loading />}
      {d && (
        <div className="grid items-start gap-3 lg:grid-cols-2" data-testid="child-today">
          <div className="flex min-w-0 flex-col gap-3">
            <PaymentCard child={d} place="top" />
            {/* Guruhi yoʻq oʻquvchida dars yoʻq: blok chiqmaydi */}
            {(d.groupName || d.attendance.records.length > 0) && <LessonHero child={d} today={today} />}
            {d.absence && <AbsenceCard ahead={d.absence} today={today} child={{ id: d.id, name: firstName(d.name) }} queryKey={["child", id]} />}
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <EssayCard child={d} today={today} />
            <TestsCard child={d} />
            <PaymentCard child={d} place="bottom" />
          </div>
        </div>
      )}
    </>
  );
}

function Loading() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Yuklanmoqda">
      <div className="flex flex-col gap-3 rounded-ds-card bg-ds-deep p-[18px]">
        <Skeleton className="w-1/4 !bg-white/25" />
        <Skeleton className="h-[26px] w-3/5 !bg-white/25" />
        <Skeleton className="h-[22px] w-1/2 !bg-white/25" />
      </div>
      <Card>
        <Skeleton className="w-1/3" />
        <Skeleton className="mt-3 h-10" />
        <Skeleton className="mt-3 w-4/5" />
      </Card>
    </div>
  );
}
