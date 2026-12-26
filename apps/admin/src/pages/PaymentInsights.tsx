import type { PaymentInsights as Insights } from "@onatili/shared";
import { Note } from "@onatili/ui";
import { useMutation } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { AiText } from "../components/AiText";
import { Spinner } from "../components/ui";
import { api, errMsg } from "../lib/api";
import { fmtShortDateTime } from "../lib/format";
import { R } from "../lib/routes";
import { useToast } from "../lib/toast";
import { GroupBars, OnlineCard, PaidCard, WhoPaid } from "./stats/PayCards";
import { PayDays } from "./stats/PayDays";

const COLUMN = "contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4";

/** Toʻlovlar tahlili: tanlangan davr uchun faqat son va diagramma. Ish (yozish, eslatish, sababi) Toʻlovlarda, qatorlar shuni ochadi (Sanjar qarori, 2026-12-26) */
export function PaymentInsightsView({ d, query }: { d: Insights; query: string }) {
  return (
    <>
      <Missing d={d} />
      {/* Telefonda bitta ustun, `order` tartibida; kompyuterda ikki ustun */}
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4">
        <div className={COLUMN}>
          <PaidCard d={d} className="order-1" />
          <WhoPaid d={d} className="order-2" />
          <OnlineCard d={d} className="order-5" />
        </div>
        <div className={COLUMN}>
          <GroupBars d={d} className="order-3" />
          <PayDays key={query} d={d} className="order-4" />
          <AiReport key={`ai ${query}`} query={query} />
        </div>
      </div>
    </>
  );
}

/** Sonlar toʻliq emasligi: narxsiz guruh yoki summasiz yozilgan eski toʻlov. Tuzatish Toʻlovlarda */
function Missing({ d }: { d: Insights }) {
  const { feeMissing, paidNoAmount, groups } = d.offline;
  const group = groups.find((g) => !g.feeUzs);
  if (!feeMissing && !paidNoAmount) return null;
  return (
    <Note className="flex flex-col gap-1.5">
      {feeMissing > 0 && (
        <p>
          {feeMissing} ta oʻquvchining guruhida oylik narx yozilmagan, shuning uchun qancha tushishi kerakligi toʻliq hisoblanmaydi.{" "}
          <Link to={R.paymentsOf({ filter: "ALL", month: d.month, ...(group && { group: group.groupId }) })} className="font-semibold underline">
            Narxini yozish
          </Link>
        </p>
      )}
      {paidNoAmount > 0 && <p>{paidNoAmount} ta toʻlov summasiz yozilgan. Oʻquvchi sahifasida bekor qilib, summasi bilan qayta yozing.</p>}
    </Note>
  );
}

/** AI xulosa: tugma bosilganda tayyorlanadi (ismlar AI'ga yuborilmaydi) */
function AiReport({ query }: { query: string }) {
  const toast = useToast();
  const [report, setReport] = useState<{ text: string; generatedAt: string } | null>(null);
  const gen = useMutation({ mutationFn: () => api.paymentAi(query), onSuccess: setReport, onError: (e) => toast(errMsg(e), "error") });
  return (
    <section className="order-6 rounded-2xl border border-violet-200 bg-violet-50 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex flex-1 items-center gap-2 font-bold">
          <Sparkles size={17} className="text-violet-700" /> AI xulosa
        </h2>
        <button className="btn-secondary btn-sm" disabled={gen.isPending} onClick={() => gen.mutate()}>
          {gen.isPending ? <Spinner /> : <Sparkles size={14} />} {report ? "Yangilash" : "Xulosa tayyorlash"}
        </button>
      </div>
      {!report && !gen.isPending && (
        <p className="mt-2 text-sm text-ink-2">
          AI tanlangan davr raqamlari va qarzdorlar roʻyxatini tahlil qilib, qisqa hisobot beradi: ahvol, prognoz, kim bilan birinchi bogʻlanish kerak va nima
          qilish. Oʻquvchilarning ismlari AIʼga yuborilmaydi.
        </p>
      )}
      {gen.isPending && <p className="mt-2 text-sm text-ink-3">Tahlil qilinmoqda… (10–30 soniya)</p>}
      {report && (
        <>
          <div className="mt-3">
            <AiText text={report.text} />
          </div>
          <p className="mt-3 text-[11px] text-ink-4">
            AI tayyorladi: {fmtShortDateTime(report.generatedAt)} · raqamlarni yuqoridagi jadvallar bilan solishtiring
          </p>
        </>
      )}
    </section>
  );
}
