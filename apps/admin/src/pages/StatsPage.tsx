import { currentMonth } from "@onatili/shared";
import { ErrorState, Page, PageHead, Segment } from "@onatili/ui";
import { LogoLoader } from "@onatili/ui/loader";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { MonthNav, monthTitleOf } from "../components/MonthNav";
import { api, errMsg } from "../lib/api";
import { can } from "../lib/session";
import { PANEL_PAGE } from "./more/MorePage";
import { PaymentInsightsView } from "./PaymentInsights";
import { StatsOverview } from "./stats/StatsOverview";

const TABS = [
  { value: "main", label: "Umumiy" },
  { value: "pay", label: "Toʻlovlar tahlili" },
] as const;

/** Statistika (panel-12): oyning sonlari, kimga eʼtibor kerak va guruhlar; ega uchun toʻlovlar tahlili */
export function StatsPage() {
  const [month, setMonth] = useState(currentMonth());
  const [params, setParams] = useSearchParams();
  const payments = can("PAYMENTS");
  const tab = payments && params.get("tab") === "pay" ? "pay" : "main";
  const q = useQuery({ queryKey: ["stats", month], queryFn: () => api.stats(month), enabled: tab === "main" });

  return (
    <Page className={PANEL_PAGE}>
      <PageHead title="Statistika" sub={monthTitleOf(month)} right={<MonthNav month={month} onChange={setMonth} />} />
      {payments && (
        <Segment
          label="Statistika boʻlimi"
          className="md:max-w-md"
          options={TABS}
          value={tab}
          onChange={(k) => setParams(k === "pay" ? { tab: "pay" } : {}, { replace: true })}
        />
      )}
      {tab === "pay" ? (
        <PaymentInsightsView month={month} />
      ) : q.isPending ? (
        <LogoLoader small className="py-24" />
      ) : q.isError ? (
        <ErrorState text={errMsg(q.error)} onRetry={() => void q.refetch()} />
      ) : (
        <StatsOverview s={q.data} />
      )}
    </Page>
  );
}
