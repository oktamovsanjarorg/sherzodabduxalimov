import { Segment } from "@onatili/ui";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { R } from "../lib/routes";

const TABS = [
  { value: R.content, label: "Darslar" },
  { value: R.contentTests, label: "Testlar" },
  { value: R.questions, label: "Savollar banki" },
] as const;

/** «Darslar va testlar»: menyuda bitta boʻlim, ichida uch roʻyxat. Tahrirlash sahifalarida (dars, test) tab chiqmaydi */
export function ContentTabs() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const current = TABS.find((t) => t.value === pathname.replace(/\/$/, ""));
  return (
    <>
      {current && <Segment label="Kontent boʻlimi" className="mb-5 font-ds sm:max-w-md" options={TABS} value={current.value} onChange={(v) => navigate(v)} />}
      <Outlet />
    </>
  );
}
