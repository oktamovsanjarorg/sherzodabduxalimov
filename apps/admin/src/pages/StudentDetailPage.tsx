import type { StudentDetail } from "@onatili/shared";
import { Segment } from "@onatili/ui";
import { LogoLoader } from "@onatili/ui/loader";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useParams } from "react-router-dom";
import { LoadFailed } from "../components/LoadFailed";
import { StudentBilling } from "../components/student/Billing";
import { StudentHeader } from "../components/student/Header";
import { StudentOverview } from "../components/student/Overview";
import { StudentParents } from "../components/student/Parents";
import { StudentActivity, StudentAttendance } from "../components/student/Records";
import { StudentResults } from "../components/student/Results";
import { ReviewCard } from "../components/student/ReviewCard";
import { StudentSettings } from "../components/student/Settings";
import { type StudentTab, useStudentTab } from "../components/student/use-tab";
import { api, errMsg } from "../lib/api";
import { R } from "../lib/routes";

const BACK = "tap inline-flex items-center gap-1.5 self-start rounded-ds-chip px-1 text-[15px] font-semibold text-ds-brand-ink";

/**
 * Oʻquvchi kartasi: tepada kimligi, ostida toʻrt boʻlim. Davomat, Ota-ona va Faollik «Umumiy» qatorlaridan ochiladi.
 * Hammasi URL'da (?tab=): eski havolalar ishlaydi, telefonning «orqaga»si ochilgan qatordan «Umumiy»ga qaytaradi.
 */
export function StudentDetailPage() {
  const { id = "" } = useParams();
  const q = useQuery({ queryKey: ["student", id], queryFn: () => api.student(id) });
  if (q.isPending) return <LogoLoader small className="py-24" />;
  if (q.isError) return <LoadFailed text={errMsg(q.error)} to={R.students} label="Oʻquvchilar roʻyxatiga qaytish" />;
  return <StudentCard s={q.data} />;
}

function StudentCard({ s }: { s: StudentDetail }) {
  const { tab, inner, open, back } = useStudentTab(s);
  const options: { value: StudentTab; label: string }[] = [
    { value: "overview", label: "Umumiy" },
    { value: "results", label: "Natijalar" },
    ...(s.billing ? [{ value: "billing" as const, label: "Toʻlov" }] : []),
    { value: "settings", label: "Sozlash" },
  ];
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-3 font-ds text-ds-base text-ds-ink [font-variant-numeric:tabular-nums] sm:gap-4">
      <button type="button" className={BACK} onClick={back}>
        <ArrowLeft size={18} aria-hidden="true" /> {inner ? "Umumiy" : "Oʻquvchilar"}
      </button>
      <StudentHeader s={s} calls={tab === "overview"} />
      {s.state === "NEW" && <ReviewCard s={s} />}
      <Segment label="Oʻquvchi boʻlimlari" options={options} value={inner ? "overview" : tab} onChange={open} className="lg:w-[480px]" />
      {tab === "overview" && <StudentOverview s={s} open={open} />}
      {tab === "results" && <StudentResults s={s} />}
      {tab === "attendance" && <StudentAttendance s={s} />}
      {tab === "billing" && <StudentBilling s={s} />}
      {tab === "parents" && <StudentParents s={s} />}
      {tab === "activity" && <StudentActivity s={s} />}
      {tab === "settings" && <StudentSettings s={s} />}
    </div>
  );
}
