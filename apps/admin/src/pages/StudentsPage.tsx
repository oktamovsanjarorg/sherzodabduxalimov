import { studentViewSections } from "@onatili/shared";
import { Card, EmptyState, ErrorState, PageHead, Skeleton } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { GroupManager } from "../components/GroupManager";
import { GroupInviteDialog } from "../components/invite/GroupInvite";
import { AddOne } from "../components/student/AddOne";
import { ListModal, type ListKind } from "../components/student/ListModal";
import { PanelSearch } from "../components/PanelUi";
import { StudentActions } from "../components/students/Actions";
import { ParentSheet } from "../components/students/ParentSheet";
import { PeopleRows, PeopleTable } from "../components/students/PeopleList";
import { nothingToReview, ReviewBlock, useReviewCounts } from "../components/students/ReviewBlock";
import { ViewButton, ViewList } from "../components/students/Views";
import { api, errMsg } from "../lib/api";
import { useIsWide } from "../lib/media";
import { R } from "../lib/routes";
import { type Person, usePeople, useStudentViews } from "../lib/students";

const NOT_GROUPS = ["all", "online", "none", "parents", "bot"];

/** Oʻquvchilar: kimlar koʻrinishini tanlaysiz, roʻyxatdan bosilganda oʻquvchi sahifasi ochiladi */
export function StudentsPage() {
  const [params, setParams] = useSearchParams();
  const wide = useIsWide();
  const views = useStudentViews();
  const review = useReviewCounts();
  const wanted = params.get("group") || "all";
  // Oʻchirilgan guruhning eski havolasi: hamma oʻquvchi koʻrinadi
  const known = !views.data || studentViewSections(views.data).some((s) => s.some((v) => v.id === wanted));
  const view = known ? wanted : "all";
  const setView = (v: string) => setParams(v === "all" ? {} : { group: v }, { replace: true });
  const [parent, setParent] = useState<Person | null>(null);
  const dialogs = useDialogs(NOT_GROUPS.includes(view) ? "" : view);
  const later = nothingToReview(review) ? review.later : 0;

  return (
    <div className="flex flex-col gap-3 font-ds text-ds-base text-ds-ink [font-variant-numeric:tabular-nums]">
      <PageHead title="Oʻquvchilar" right={<StudentActions wide={wide} later={later} {...dialogs.actions} />} />
      <ReviewBlock counts={review} />
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[236px_minmax(0,1fr)] xl:grid-cols-[264px_minmax(0,1fr)] lg:items-start">
        {wide && (
          <div className="flex flex-col gap-2">
            {views.data ? (
              <Card className="!p-1.5">
                <ViewList counts={views.data} value={view} onChange={setView} />
              </Card>
            ) : (
              <Skeleton className="h-80" />
            )}
            {later > 0 && (
              <Link to={R.reviewTab("old")} className="px-3 py-2 text-[14px] font-semibold text-ds-brand-ink">
                Eski soʻrovlar va arxiv ({later})
              </Link>
            )}
          </div>
        )}
        <People
          key={view}
          view={view}
          wide={wide}
          onParent={setParent}
          picker={views.data ? <ViewButton counts={views.data} value={view} onChange={setView} /> : <Skeleton className="h-[52px]" />}
        />
      </div>
      {dialogs.node}
      {parent?.parent && <ParentSheet u={parent.parent} onClose={() => setParent(null)} />}
    </div>
  );
}

/** Qidiruv va roʻyxat */
function People({ view, wide, picker, onParent }: { view: string; wide: boolean; picker: ReactNode; onParent: (p: Person) => void }) {
  const [text, setText] = useState("");
  const q = text.trim();
  const { people, isPending, error, refetch } = usePeople(view, q);
  const search = <PanelSearch label="Oʻquvchi yoki ota-ona: ism, telefon" value={text} onChange={(e) => setText(e.target.value)} />;
  const listKey = `${view}|${q}`;
  const body = error ? (
    <ErrorState text={errMsg(error)} onRetry={refetch} />
  ) : isPending ? (
    <div aria-busy="true" className="flex flex-col gap-2">
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-14" />
      ))}
    </div>
  ) : people.length === 0 ? (
    <Nobody q={q} wide={wide} />
  ) : wide ? (
    <PeopleTable people={people} listKey={listKey} onParent={onParent} />
  ) : (
    <PeopleRows people={people} listKey={listKey} onParent={onParent} />
  );
  if (!wide)
    return (
      <>
        {search}
        {/* Qidiruv hammadan izlaydi: tanlov bu paytda ishlamaydi */}
        {!q && picker}
        {body}
      </>
    );
  return (
    <Card flush>
      <div className="p-3">{search}</div>
      {error || isPending ? <div className="px-3 pb-3">{body}</div> : body}
    </Card>
  );
}

function Nobody({ q, wide }: { q: string; wide: boolean }) {
  const empty = q ? (
    <EmptyState title="Topilmadi" text={`«${q}» boʻyicha oʻquvchi ham, ota-ona ham yoʻq.`} />
  ) : (
    <EmptyState title="Bu yerda hali hech kim yoʻq" text={`Oʻquvchini «${wide ? "Oʻquvchi qoʻshish" : "+"}» tugmasi bilan kiriting yoki guruhga qoʻshing.`} />
  );
  return wide ? empty : <Card>{empty}</Card>;
}

/** Oynalar. Havola bilan ham ochiladi: ?add=1 (bitta oʻquvchi), ?add=phones (ota-ona raqamlari), ?groups=1 */
function useDialogs(groupId: string) {
  const [params, setParams] = useSearchParams();
  const add = params.get("add");
  const group = params.get("group");
  const [open, setOpen] = useState<"add" | "list" | "groups" | "invite" | null>(
    params.get("groups") === "1" ? "groups" : add === "phones" ? "list" : add ? "add" : null,
  );
  const [kind, setKind] = useState<ListKind>(add === "phones" ? "phones" : "students");
  const groups = useQuery({ queryKey: ["groups"], queryFn: api.groups, enabled: open === "groups" });
  const close = () => {
    setOpen(null);
    setKind("students");
    // Sahifa yangilansa oyna qayta ochilib qolmasin
    if (add || params.get("groups")) setParams(group ? { group } : {}, { replace: true });
  };
  return {
    actions: {
      onAdd: () => setOpen("add"),
      onList: () => setOpen("list"),
      onGroups: () => setOpen("groups"),
      onInvite: () => setOpen("invite"),
    },
    node: (
      <>
        {open === "groups" && groups.data && <GroupManager groups={groups.data} onClose={close} />}
        {open === "add" && <AddOne groupId={groupId} onClose={close} />}
        {open === "invite" && <GroupInviteDialog groupId={groupId} onClose={close} />}
        {open === "list" && <ListModal kind={kind} groupId={groupId} onClose={close} />}
      </>
    ),
  };
}
