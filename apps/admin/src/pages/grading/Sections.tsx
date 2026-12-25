import { Page, PageHead } from "@onatili/ui";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { R } from "../../lib/routes";
import { GroupEssays } from "../GroupEssays";
import { OfflineEssays } from "../OfflineEssays";
import { PANEL_PAGE } from "../more/MorePage";

const Back = () => (
  <Link to={R.grading} className="inline-flex min-h-[44px] items-center gap-1.5 px-1 text-[15px] font-semibold text-ds-brand-ink">
    <ArrowLeft size={18} aria-hidden="true" /> Baholash
  </Link>
);

/** Qogʻoz sinov yozma ishlari: varaq yuklash va AIʼga yuborish. Ishning oʻzi baholash ekranida ochiladi */
export function GradingTests() {
  return (
    <Page className={PANEL_PAGE}>
      <Back />
      <PageHead title="Sinov yozma ishlari" sub="Varaqni suratga oling, kerak boʻlsa AIʼga yuboring. Ball faqat siz tasdiqlaganingizda natijaga yoziladi." />
      <div className="rounded-ds-card bg-ds-paper p-3 md:p-4">
        <OfflineEssays />
      </div>
    </Page>
  );
}

/** Guruh essesi: guruhga bitta mavzu, har oʻquvchining varagʻini suratga olish */
export function GradingGroups() {
  return (
    <Page className={PANEL_PAGE}>
      <Back />
      <PageHead title="Guruh essesi" sub="Mavzuni bir marta yozing, keyin har oʻquvchining varagʻini suratga oling." />
      <div className="rounded-ds-card bg-ds-paper p-3 md:p-4">
        <GroupEssays />
      </div>
    </Page>
  );
}
