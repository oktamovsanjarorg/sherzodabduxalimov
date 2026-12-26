import { formatMoney, formatSum, monthLabel, type StudentDetail } from "@onatili/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api, errMsg } from "../../lib/api";
import { fmtDate } from "../../lib/format";
import { useToast } from "../../lib/toast";
import { PayDialog } from "../PayDialog";
import { FeeDialog } from "../payments/FeeDialog";
import { RestSheet } from "../payments/RestSheet";
import { PayStateBadge } from "../payments/PayStateBadge";
import { Badge, ConfirmButton } from "../ui";
import { useLedgerRefresh } from "../payments/useLedger";
import { AppPayments, CancelledMonths } from "./AppPayments";
import { PlanModal } from "./PlanModal";
import { Section } from "./shared";

const date = fmtDate;

function feeText(b: NonNullable<StudentDetail["billing"]>): string {
  if (b.ownFeeUzs === 0) return "Bepul oʻqiydi";
  if (b.ownFeeUzs) return `Chegirma: ${formatSum(b.ownFeeUzs)} soʻm/oy`;
  return b.groupFeeUzs ? `${formatSum(b.groupFeeUzs)} soʻm/oy` : "Guruhga oylik narx yozilmagan";
}

/** To'lovlar: offline oylar, online obuna, chek orqali to'lovlar (faqat egaga) */
export function StudentBilling({ s }: { s: StudentDetail }) {
  const toast = useToast();
  const qc = useQueryClient();
  const b = s.billing!;
  const [paying, setPaying] = useState<string | null>(null);
  const [rest, setRest] = useState<string | null>(null);
  const [pricing, setPricing] = useState(false);
  const [planning, setPlanning] = useState(false);
  const refreshLedger = useLedgerRefresh();
  const refreshAll = () => {
    for (const key of ["subscriptions", "payments", "dashboard"]) void qc.invalidateQueries({ queryKey: [key] });
    refreshLedger();
  };
  const unmark = useMutation({
    mutationFn: (month: string) => api.unmarkOffline(s.studentId, month), // to'lovning o'z oyi: davr boshqa oydan boshlangan bo'lishi mumkin
    onSuccess: () => (toast("Toʻlov bekor qilindi"), refreshAll()),
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <Section title="Toʻlovlar">
      <div className="space-y-4">
        {s.group && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {s.payState && <PayStateBadge state={s.payState} />}
            <span className="min-w-0 flex-1">{feeText(b)}</span>
            <button className="btn-secondary btn-sm" onClick={() => setPricing(true)}>
              Narxi
            </button>
          </div>
        )}
        {pricing && (
          <FeeDialog
            studentId={s.studentId}
            name={s.name}
            ownFeeUzs={b.ownFeeUzs}
            groupFeeUzs={b.groupFeeUzs}
            onClose={() => setPricing(false)}
            onDone={refreshAll}
          />
        )}
        {b.offlineMonths.length > 0 && (
          <div>
            <p className="label">Oylik toʻlov (offline guruh)</p>
            <div className="divide-y divide-line">
              {b.offlineMonths.map((m) => (
                // Tor telefonda summa va davr oy nomi ostiga tushadi (ustunga siqilib qolmasin)
                <div key={m.month} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2 text-sm">
                  <span className="min-w-[6.5rem] flex-1 capitalize">{monthLabel(m.month)}</span>
                  {m.paid ? (
                    <>
                      <span className="shrink-0 whitespace-nowrap">
                        <Badge tone="green">
                          {m.amountUzs ? `${formatSum(m.amountUzs)} soʻm` : "toʻlangan"}
                          {m.note ? ` · ${m.note}` : ""}
                        </Badge>
                      </span>
                      {m.period && <span className="shrink-0 whitespace-nowrap text-[11px] text-ink-3">{m.period}</span>}
                      {m.rest && (
                        <button className="btn-secondary btn-sm" onClick={() => setRest(m.paymentMonth ?? m.month)}>
                          Yana {formatMoney(m.rest.restUzs)} qoldi
                        </button>
                      )}
                      <ConfirmButton
                        label="Bekor qilinsinmi?"
                        title="Toʻlovni bekor qilish"
                        className="btn-ghost btn-sm -mr-2 ml-auto text-red-600"
                        onConfirm={() => unmark.mutate(m.paymentMonth ?? m.month)}
                      >
                        <RotateCcw size={14} /> Bekor qilish
                      </ConfirmButton>
                    </>
                  ) : b.ownFeeUzs === 0 ? (
                    <Badge tone="blue">bepul</Badge>
                  ) : (
                    <>
                      <span className="shrink-0 whitespace-nowrap">
                        <Badge tone={s.payState === "DEBTOR" ? "red" : "gray"}>toʻlanmagan</Badge>
                      </span>
                      <button className="btn-primary btn-sm" onClick={() => setPaying(m.month)}>
                        Toʻladi
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>
            <p className="mt-1 text-xs text-ink-3">«Toʻladi»da davr (oʻquvchining oʻz sanasidan) va pul olingan kun tanlanadi.</p>
            {rest && <RestSheet studentId={s.studentId} month={rest} onClose={() => setRest(null)} onDone={refreshAll} />}
            {paying && <PayDialog studentId={s.studentId} month={paying} onClose={() => setPaying(null)} onDone={refreshAll} />}
          </div>
        )}
        {planning && <PlanModal s={s} onClose={() => setPlanning(false)} onDone={refreshAll} />}
        <div>
          <p className="label">Online obuna</p>
          {b.subscription ? (
            <p className="text-sm">
              <Badge tone="green">{b.subscription.planName}</Badge> {date(b.subscription.endsAt)} gacha
            </p>
          ) : (
            <p className="text-sm text-ink-3">
              Faol obuna yoʻq.{" "}
              {s.group ? (
                <Link to="/payments?tab=SUBS" className="font-semibold text-brand">
                  Qoʻlda obuna berish
                </Link>
              ) : (
                <button className="btn-primary btn-sm mt-2 flex" onClick={() => setPlanning(true)}>
                  Pul toʻladi
                </button>
              )}
            </p>
          )}
        </div>
        <AppPayments s={s} payments={b.payments} onDone={refreshAll} />
        <CancelledMonths list={b.cancelledMonths} />
      </div>
    </Section>
  );
}
