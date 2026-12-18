import { Card, Chips, EmptyState, ErrorState, Page, PageHead, Skeleton } from "@onatili/ui";
import { firstName } from "./childText";
import { ChildToday } from "./ChildToday";
import { PendingChild } from "./PendingChild";
import { PreviewSearch } from "./PreviewSearch";
import { useChildren } from "./useChildren";

/**
 * «Farzandim» tabi (maket ilova-14, ilova-15): bir nechta farzand boʻlsa tepada tanlov, tanlangan farzandning sahifasi.
 * Ustoz hali tasdiqlamagan boʻlsa: nima boʻlishi va qachon. Xodim («ota-ona koʻrinishi») istalgan oʻquvchini qidirib ochadi.
 */
export function ChildHomePage() {
  const { query, list, current, pick, canPreview, setPreview } = useChildren();
  const anyApproved = list.some((c) => c.status === "APPROVED");
  return (
    <Page className="mx-auto w-full max-w-xl lg:max-w-5xl" data-testid="child-home">
      {canPreview && <PreviewSearch onPick={setPreview} />}
      {list.length > 1 && current && (
        <Chips label="Farzand" className="pt-1" options={list.map((c) => ({ value: c.id, label: firstName(c.name) }))} value={current.id} onChange={pick} />
      )}
      {!list.length && query.isPending && (
        <Card aria-busy="true" aria-label="Yuklanmoqda">
          <Skeleton className="w-1/3" />
          <Skeleton className="mt-3 h-10" />
        </Card>
      )}
      {!list.length && query.isError && <ErrorState text="Internetni tekshirib, qayta urinib koʻring." onRetry={() => void query.refetch()} />}
      {query.isSuccess && !list.length && (
        <EmptyState
          title={canPreview ? "Oʻquvchini tanlang" : "Hali farzand ulanmagan"}
          text={
            canPreview
              ? "Yuqoridan oʻquvchini qidiring: uning ota-onasi koʻradigan sahifa ochiladi."
              : "Farzandingiz ilovasidagi «Profil» boʻlimidan sizga havola yuboradi. Shu havolani ochsangiz, farzandingiz shu yerda chiqadi."
          }
        />
      )}
      {current?.status === "PENDING" && (
        <>
          <PageHead title={anyApproved ? firstName(current.name) : "Xush kelibsiz"} sub={anyApproved ? "Ustoz tasdigʻi kutilmoqda" : undefined} />
          <PendingChild name={current.name} />
        </>
      )}
      {current?.status === "APPROVED" && <ChildToday key={current.id} id={current.id} name={current.name} groupName={current.groupName} />}
    </Page>
  );
}
