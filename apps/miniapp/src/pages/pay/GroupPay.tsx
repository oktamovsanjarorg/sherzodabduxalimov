import { formatMoney, formatSum, payStatusText, rejectedText, type BillingView, type MyOfflineBilling, type PaidPeriod } from "@onatili/shared";
import { Button, Card, CardHead, List, Note, Row } from "@onatili/ui";
import { compressImage } from "@onatili/ui/image";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { PageFoot } from "../../components/InnerPage";
import { api } from "../../lib/api";
import { dayMonth } from "../../lib/dates";
import { hapticResult } from "../../lib/telegram";
import { CheckedPayments, PayNote, PayStatus, PendingReceipt, sendError, TransferCard } from "./PayParts";
import { ReceiptButton } from "./ReceiptButton";

/** «Du-Chor-Ju 9:00 guruhi, oyiga 350 000 soʻm» */
export function groupLine(o: MyOfflineBilling) {
  const name = /guruh/i.test(o.groupName) ? o.groupName : `${o.groupName} guruhi`;
  return o.monthlyFeeUzs ? `${name}, oyiga ${formatMoney(o.monthlyFeeUzs)}` : name;
}

/** Pastdagi yagona amal: rasm tanlanishi bilan chek yuboriladi (F-02) */
function SendReceipt() {
  const qc = useQueryClient();
  const send = useMutation({
    mutationFn: async (f: File) => api.submitPayment({ group: "1" }, await compressImage(f), ""),
    onSuccess: () => {
      hapticResult("success");
      return qc.invalidateQueries({ queryKey: ["billing"] });
    },
  });
  return (
    <PageFoot>
      {send.isError && <Note tone="bad">{sendError(send.error)}</Note>}
      <ReceiptButton onPick={(f) => send.mutate(f)} busy={send.isPending} />
    </PageFoot>
  );
}

/** Toʻlangan davrlar: qaysi kundan qaysi kungacha */
function Periods({ rows }: { rows: PaidPeriod[] }) {
  if (!rows.length) return null;
  return (
    <Card flush data-testid="pay-history">
      <CardHead title="Toʻlovlar tarixi" className="!mb-0 px-4 pb-1 pt-4" />
      <List>
        {rows.map((h) => (
          <Row
            key={h.start}
            title={
              // Tor ekranda «10-» va «dekabr» ikki qatorga ajralmasin
              <>
                <span className="whitespace-nowrap">{dayMonth(h.start)} –</span> <span className="whitespace-nowrap">{dayMonth(h.end)}</span>
              </>
            }
            sub={`${dayMonth(h.paidOn)} kuni toʻlangan`}
            value={`${formatSum(h.amountUzs)} soʻm`}
          />
        ))}
      </List>
    </Card>
  );
}

/** Karta kiritilmagan: naqd toʻlash yoki ustozdan soʻrash */
function NoCard() {
  const navigate = useNavigate();
  return (
    <Card data-testid="pay-no-card">
      <CardHead title="Qanday toʻlash" className="!mb-1" />
      <p className="text-ds-sm text-ds-ink2">Karta raqami hali kiritilmagan. Darsda naqd toʻlang yoki ustozdan soʻrang.</p>
      <Button full variant="sec" className="mt-3" onClick={() => navigate("/chat")}>
        Ustozga yozish
      </Button>
    </Card>
  );
}

/** Guruh oʻquvchisi: qancha va qachongacha, karta, toʻlangan davrlar; pastda chek yuborish */
export function GroupPay({ o, b }: { o: MyOfflineBilling; b: BillingView }) {
  const status = payStatusText(o);
  const free = o.monthlyFeeUzs === 0;
  const owes = status?.tone === "bad" || status?.tone === "warn";
  // Chek ustozda turganda «toʻlashingiz kerak» deyilmaydi va karta koʻrsatilmaydi: ikki marta oʻtkazib yubormasin
  const showCard = !free && !o.pending;
  const canSend = !!b.card && !!o.monthlyFeeUzs && !o.pending;
  return (
    <>
      {status && !(o.pending && owes) && <PayStatus status={status} />}
      {o.pending && <PendingReceipt p={o.pending}>Tasdiqlangach botda xabar keladi.</PendingReceipt>}
      {showCard && o.rejected && <PayNote tone="bad" {...rejectedText(o.rejected.reviewNote)} data-testid="pay-rejected" />}
      {showCard &&
        (b.card ? (
          <TransferCard title="Kartaga oʻtkazish" card={b.card}>
            <p className="mt-2 text-ds-sm text-ds-ink2">
              {canSend ? "Oʻtkazgach chek rasmini pastdagi tugma bilan yuboring." : "Oʻtkazgach chekni ustozga koʻrsating."} Darsda naqd toʻlasangiz ham
              boʻladi.
            </p>
          </TransferCard>
        ) : (
          <NoCard />
        ))}
      <Periods rows={o.history ?? []} />
      <CheckedPayments title="Boshqa toʻlovlar" items={b.history.filter((h) => h.status !== "PENDING" && h.isGroupFee === false)} />
      {canSend && <SendReceipt />}
    </>
  );
}
