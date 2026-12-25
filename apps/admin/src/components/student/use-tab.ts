import type { StudentDetail } from "@onatili/shared";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { R } from "../../lib/routes";

export type StudentTab = "overview" | "results" | "billing" | "settings" | StudentInner;
/** «Umumiy» qatoridan ochiladiganlar */
type StudentInner = "attendance" | "parents" | "activity";
const INNER: readonly StudentTab[] = ["attendance", "parents", "activity"];
const ALL: readonly StudentTab[] = ["overview", "results", "billing", "settings", ...INNER];

/** Ochiq boʻlim URL'dan. Xodim toʻlovni koʻra olmasa (billing yoʻq), toʻlov havolasi «Umumiy»ni ochadi */
export function useStudentTab({ billing, group }: StudentDetail) {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { state } = useLocation() as { state: { fromCard?: boolean } | null };
  const asked = ALL.find((t) => t === params.get("tab")) ?? "overview";
  const tab = asked === "billing" && !billing ? "overview" : asked;
  const inner = INNER.includes(tab);

  const open = (t: StudentTab) => {
    // Boʻlimlar tarixga yozilmaydi, qatordan ochilgani yoziladi: «orqaga» «Umumiy»ga qaytaradi
    const deeper = INNER.includes(t) && !inner;
    navigate(`${R.student(id)}${t === "overview" ? "" : `?tab=${t}`}`, { replace: !deeper, state: deeper ? { fromCard: true } : null });
    window.scrollTo({ top: 0 });
  };
  const back = () => {
    if (!inner) navigate(`${R.students}${group ? `?group=${group.id}` : ""}`);
    else if (state?.fromCard) navigate(-1);
    else open("overview");
  };
  return { tab, inner, open, back };
}
