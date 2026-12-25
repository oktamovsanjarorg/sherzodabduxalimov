import { attendanceLine, debtText, formatDay, formatScore, formatWhen, parentLine, placeLabel, type StudentDetail, tashkentToday } from "@onatili/shared";
import { Card, Grade, List, Note, Row, Tag } from "@onatili/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { api, errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";
import { StudentQrButton } from "../invite/StudentInvite";
import { AiSummary } from "./AiSummary";
import { CopyField } from "./shared";
import type { StudentTab } from "./use-tab";

type Open = (t: StudentTab) => void;

/** Umumiy: qarzi, toʻrtta qator (har biri oʻz boʻlimini ochadi) va AI xulosasi */
export function StudentOverview({ s, open }: { s: StudentDetail; open: Open }) {
  return (
    <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4">
      <div className="flex min-w-0 flex-col gap-3">
        <Alerts s={s} open={open} />
        <Card flush>
          <List>
            <AttendanceRow s={s} open={open} />
            <LastTestRow s={s} open={open} />
            <Row
              chevron
              title="Ota-ona"
              sub={parentLine(s)}
              value={s.parents.pending > 0 ? <Tag tone="warn">Tasdiqlash</Tag> : undefined}
              onClick={() => open("parents")}
            />
            <Row chevron title="Ilovadagi faolligi" sub={activitySub(s)} onClick={() => open("activity")} />
          </List>
        </Card>
      </div>
      <AiSummary id={s.studentId} />
    </div>
  );
}

function Alerts({ s, open }: { s: StudentDetail; open: Open }) {
  const debt = s.billing?.debt;
  const text = debt && debtText(debt);
  return (
    <>
      {debt && text && (
        <NoteButton tone={debt.state === "DEBTOR" ? "bad" : "warn"} onClick={() => open("billing")}>
          <b className="block font-[650]">{text.title}</b>
          {text.sub}
        </NoteButton>
      )}
      {s.group && !s.startedOn && (
        <NoteButton tone="warn" onClick={() => open("settings")}>
          <b className="block font-[650]">Oʻqishni boshlagan sanasi yoʻq</b>
          Kiritilmasa, toʻlov muddati hisoblanmaydi
        </NoteButton>
      )}
      {!s.telegramLinked && <ConnectCard s={s} />}
    </>
  );
}

const NoteButton = ({ tone, onClick, children }: { tone: "bad" | "warn"; onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className="block w-full rounded-ds-ctl text-left">
    <Note tone={tone} role="note" className="px-4 text-[15px]">
      {children}
    </Note>
  </button>
);

function AttendanceRow({ s, open }: { s: StudentDetail; open: Open }) {
  const a = attendanceLine(s.attendance30);
  const bad = s.attendance30.absent >= 3;
  return (
    <Row
      chevron
      title="Davomat"
      sub={a.sub}
      value={a.percent === null ? undefined : <span className={bad ? "text-ds-pen" : undefined}>{a.percent}%</span>}
      onClick={() => open("attendance")}
    />
  );
}

/** Qogʻoz sinov boʻlmasa, ilovadagi testlar oʻrtachasi */
function LastTestRow({ s, open }: { s: StudentDetail; open: Open }) {
  const x = s.externalResults[0];
  if (!x) {
    const { testsTaken, averagePercent } = s.stats;
    if (!testsTaken) return <Row chevron title="Oxirgi sinov" sub="Hali sinov natijasi yoʻq" onClick={() => open("results")} />;
    return (
      <Row
        chevron
        title="Ilovadagi testlar"
        sub={`${testsTaken} ta test, oʻrtacha`}
        value={averagePercent === null ? undefined : `${averagePercent}%`}
        onClick={() => open("results")}
      />
    );
  }
  return (
    <Row
      chevron
      title="Oxirgi sinov"
      sub={
        <>
          {x.title}
          {x.takenAt && (
            <>
              , <span className="whitespace-nowrap">{dayOf(x.takenAt)}</span>
            </>
          )}
        </>
      }
      value={
        <span className="flex items-center gap-3">
          {x.grade && <Grade value={x.grade} className="!h-8 !min-w-[34px] !text-[16px]" />}
          {x.scaledScore === null ? `${Math.round(x.percent)}%` : formatScore(x.scaledScore)}
        </span>
      }
      onClick={() => open("results")}
    />
  );
}

export const dayOf = (iso: string) => formatDay(tashkentToday(new Date(iso).getTime()));

function activitySub(s: StudentDetail): string {
  const at = s.activity.lastAppAt;
  if (!at) return s.telegramLinked ? "Ilovani hali ochmagan" : "Botga hali kirmagan";
  return `Oxirgi kirgani: ${formatWhen(new Date(at).getTime()).replace(/^(Bugun|Kecha) /, (_, d: string) => `${d.toLowerCase()}, `)}`;
}

function ConnectCard({ s }: { s: StudentDetail }) {
  const qc = useQueryClient();
  const toast = useToast();
  const reset = useMutation({
    mutationFn: () => api.resetStudentInvite(s.studentId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["student", s.studentId] }),
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <div className="rounded-ds-ctl bg-ds-gold-soft px-4 py-[11px] text-[15px] text-ds-gold-ink">
      <p>
        <b className="font-[650]">Hali botga kirmagan.</b> Shu havolani oʻquvchiga yuboring:
      </p>
      <div className="mt-2">
        {s.inviteUrl ? (
          <div className="space-y-2">
            <CopyField value={s.inviteUrl} />
            <StudentQrButton name={s.name} place={placeLabel(s)} url={s.inviteUrl} />
          </div>
        ) : (
          <button type="button" className="btn-secondary btn-sm" disabled={reset.isPending} onClick={() => reset.mutate()}>
            Shaxsiy havola yaratish
          </button>
        )}
      </div>
      <details className="mt-2 text-ds-sm">
        <summary className="cursor-pointer font-semibold">Bu nima uchun kerak?</summary>
        <p className="mt-1">
          Havolani bossa yoki botda telefonini ulashsa ({s.phone ?? "hozir raqami kiritilmagan"}), hisobi shu yozuvga oʻzi bogʻlanadi. Davomat va toʻlovni
          hozirdan belgilayverasiz.
        </p>
      </details>
    </div>
  );
}
