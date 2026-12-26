import { formatWhen, type StudentSummaryReply, type StudentSummaryView } from "@onatili/shared";
import { Button, Card, Skeleton } from "@onatili/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { useRef } from "react";
import { api, errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";

const when = (iso: string) => formatWhen(new Date(iso).getTime()).replace(/^(Bugun|Kecha) /, "$1, ");

/** AI xulosasi: oʻquvchi haqida eng muhim ikki gap. Faqat ustoz bosganda soʻraladi va saqlanadi */
export function AiSummary({ id }: { id: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const key = ["student-summary", id];
  const q = useQuery({ queryKey: key, queryFn: () => api.studentSummary(id) });
  // Tez ikki marta bosilganda isPending hali yangilanmagan boʻladi
  const busy = useRef(false);
  const ask = useMutation({
    mutationFn: () => api.askStudentSummary(id),
    onSuccess: ({ unchanged, ...view }: StudentSummaryReply) => {
      qc.setQueryData<StudentSummaryView>(key, view);
      if (unchanged && view.summary) toast("Yangi natija yoʻq, xulosa oʻzgarmadi");
    },
    onSettled: () => {
      busy.current = false;
    },
  });
  const run = () => {
    if (busy.current) return;
    busy.current = true;
    ask.mutate();
  };
  const d = q.data;
  return (
    <Card aria-label="AI xulosasi" aria-busy={ask.isPending}>
      {q.isPending ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-6 w-2/5" />
          <Skeleton className="h-ds-btn w-full" />
        </div>
      ) : d?.summary ? (
        <Written summary={d.summary} outdated={d.outdated} pending={ask.isPending} run={run} />
      ) : (
        <>
          <div className="flex items-center gap-3">
            <span className="grid size-11 flex-none place-items-center rounded-[14px] bg-ds-soft text-ds-brand-ink">
              <Sparkles size={21} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-ds-h2 font-[650]">AI xulosasi</h2>
              <p className="text-ds-sm text-ds-ink2">{d && !d.enough ? "Hali xulosa uchun natija kam" : "Eng muhim gap, ikki qatorda"}</p>
            </div>
          </div>
          {d?.enough && (
            <Button full className="mt-3" disabled={ask.isPending} onClick={run}>
              {ask.isPending ? "Natijalar oʻqilmoqda…" : "Xulosa soʻrash"}
            </Button>
          )}
        </>
      )}
      {q.isError && <Failed text={errMsg(q.error)} retry={() => void q.refetch()} />}
      {ask.isError && !ask.isPending && <Failed text={errMsg(ask.error)} retry={run} />}
    </Card>
  );
}

function Written({
  summary,
  outdated,
  pending,
  run,
}: {
  summary: { lines: string[]; createdAt: string };
  outdated: boolean;
  pending: boolean;
  run: () => void;
}) {
  return (
    <>
      <div className="mb-2.5 flex items-center gap-2.5">
        <Sparkles size={21} aria-hidden="true" className="flex-none text-ds-brand-ink" />
        <h2 className="min-w-0 flex-1 text-ds-h2 font-[650]">AI xulosasi</h2>
        <time dateTime={summary.createdAt} className="flex-none text-ds-sm text-ds-ink2">
          {when(summary.createdAt)}
        </time>
      </div>
      <div className="flex flex-col gap-1.5 text-[16.5px] leading-[1.45]">
        {summary.lines.map((l) => (
          <p key={l} className="break-words">
            {l}
          </p>
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3">
        <button type="button" disabled={pending} onClick={run} className="min-h-ds-tap font-semibold text-ds-brand-ink disabled:opacity-60">
          {pending ? "Yangilanmoqda…" : "Yangilash"}
        </button>
        {outdated && !pending && <span className="text-ds-sm text-ds-ink2">Yangi natija qoʻshilgan</span>}
      </div>
    </>
  );
}

const Failed = ({ text, retry }: { text: string; retry: () => void }) => (
  <div role="alert" className="mt-3 rounded-ds-ctl bg-ds-pen-soft px-4 py-2.5 text-[15px] text-ds-pen-ink">
    <p>{text}</p>
    <button type="button" onClick={retry} className="min-h-ds-tap font-semibold text-ds-pen">
      Qayta urinish
    </button>
  </div>
);
