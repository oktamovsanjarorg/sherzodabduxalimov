import { rangeTitle } from "@onatili/shared";
import { ErrorState, Page, PageHead, Segment } from "@onatili/ui";
import { LogoLoader } from "@onatili/ui/loader";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { api, errMsg } from "../lib/api";
import { can } from "../lib/session";
import { PANEL_PAGE } from "./more/MorePage";
import { PaymentInsightsView } from "./PaymentInsights";
import { PeriodPicker } from "./stats/PeriodPicker";
import { StatsOverview } from "./stats/StatsOverview";
import { usePeriod } from "./stats/usePeriod";

const TABS = [
  { value: "main", label: "Umumiy" },
  { value: "pay", label: "Toʻlovlar tahlili" },
] as const;

/** Statistika (panel-12): davr tepada bir marta tanlanadi, ikkala boʻlimdagi hamma blok shu davrdan chiqadi */
export function StatsPage() {
  const [params, setParams] = useSearchParams();
  const period = usePeriod();
  const payments = can("PAYMENTS");
  const tab = payments && params.get("tab") === "pay" ? "pay" : "main";
  const main = useQuery({ queryKey: ["stats", period.query], queryFn: () => api.stats(period.query), enabled: tab === "main" });
  const pay = useQuery({ queryKey: ["payment-insights", period.query], queryFn: () => api.paymentInsights(period.query), enabled: tab === "pay" });
  const q = tab === "pay" ? pay : main;
  const range = period.range ?? q.data?.range ?? null;
  const open = (k: "main" | "pay") =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        if (k === "pay") p.set("tab", k);
        else p.delete("tab");
        return p;
      },
      { replace: true },
    );

  return (
    <Page className={PANEL_PAGE}>
      <PageHead title="Statistika" sub={range ? rangeTitle(range, period.today) : "Hammasi"} />
      {payments && <Segment label="Statistika boʻlimi" className="md:max-w-md" options={TABS} value={tab} onChange={open} />}
      <PeriodPicker period={period} shown={range} />
      {q.isPending ? (
        <LogoLoader small className="py-24" />
      ) : q.isError ? (
        <ErrorState text={errMsg(q.error)} onRetry={() => void q.refetch()} />
      ) : tab === "pay" && pay.data ? (
        <PaymentInsightsView d={pay.data} query={period.query} />
      ) : (
        main.data && <StatsOverview s={main.data} query={period.query} />
      )}
    </Page>
  );
}
