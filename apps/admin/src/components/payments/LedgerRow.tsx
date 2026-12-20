import { formatSum, PAY_GRACE_DAYS, periodLabel, shortDate, type OfflineLedgerRow } from "@onatili/shared";
import { useMutation } from "@tanstack/react-query";
import { Phone, Undo2 } from "lucide-react";
import { Link } from "react-router-dom";
import { api, errMsg } from "../../lib/api";
import { fmtYmd } from "../../lib/format";
import { useToast } from "../../lib/toast";
import { Badge, ConfirmButton } from "../ui";
import { PayStateBadge } from "./PayStateBadge";

const UNDO_MS = 60_000;

interface Actions {
  onPay: () => void;
  onFee: () => void;
  onChanged: () => void;
}

/** Guruh ro'yxatidagi bitta o'quvchi: holati, davri va shu yerdagi amallar */
export function LedgerRow({ r, month, groupName, ...a }: { r: OfflineLedgerRow; month: string; groupName?: string } & Actions) {
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
      <div className="w-full min-w-0 sm:w-auto sm:flex-1">
        <Link to={`/students/${r.studentId}`} className="block break-words font-semibold hover:underline sm:truncate">
          {r.name}
        </Link>
        <p className="truncate text-xs text-ink-3">
          {r.username ? `@${r.username}` : ""}
          {r.phone && (
            <a href={`tel:${r.phone}`} className="ml-2 inline-flex items-center gap-1 font-semibold text-brand">
              <Phone size={11} /> {r.phone}
            </a>
          )}
          {!r.approvedParents && <span className="ml-2 font-semibold text-amber-800">ota-ona ulanmagan</span>}
        </p>
        <p className="text-xs text-ink-3">
          {groupName && <b className="font-semibold text-ink-2">{groupName} · </b>}
          {r.startedOn ? `Boshlagan ${fmtYmd(r.startedOn)}` : "Boshlagan sanasi yoʻq"}
          {r.lastLesson && ` · oxirgi darsi ${shortDate(r.lastLesson)}`}
        </p>
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1 sm:flex-none sm:items-end sm:text-right">
        <PayStateBadge state={r.state} days={r.days} />
        <Details r={r} />
      </div>
      <RowButtons r={r} month={month} {...a} />
    </div>
  );
}

function Details({ r }: { r: OfflineLedgerRow }) {
  if (r.state === "FREE") return null;
  return (
    <>
      {r.paid ? (
        <span className="text-[11px] text-ink-3">
          {formatSum(r.paid.amountUzs)} soʻm{r.paid.note ? ` · ${r.paid.note}` : ""} · {periodLabel(r.paid.periodStart, r.paid.periodEnd)} · toʻladi{" "}
          {shortDate(r.paid.paidOn)}
        </span>
      ) : (
        <span className="text-[11px] text-ink-3">{r.coveredUntil ? `${shortDate(r.coveredUntil)} gacha toʻlagan` : "Hali toʻlov kiritilmagan"}</span>
      )}
      {r.paid && r.paid.lateDays > PAY_GRACE_DAYS && <span className="text-[11px] text-ink-4">davr boshidan {r.paid.lateDays} kun keyin</span>}
      {!!r.ownFeeUzs && <Badge tone="blue">chegirma: {formatSum(r.ownFeeUzs)} soʻm</Badge>}
    </>
  );
}

function RowButtons({ r, month, onPay, onFee, onChanged }: { r: OfflineLedgerRow; month: string } & Actions) {
  const toast = useToast();
  const onError = (e: unknown) => toast(errMsg(e), "error");
  const unmark = useMutation({
    mutationFn: () => api.unmarkOffline(r.studentId, r.paid?.month ?? month),
    onSuccess: () => (toast("Toʻlov belgisi olib tashlandi"), onChanged()),
    onError,
  });
  const start = useMutation({
    mutationFn: (startedOn: string) => api.updateStudent(r.studentId, { startedOn }),
    onSuccess: () => {
      toast("Boshlagan sana saqlandi");
      onChanged();
    },
    onError,
  });
  const first = r.state === "NO_START" ? r.firstLesson : null;
  // Xato bosilgan bo'lsa: 1 daqiqa ichida bir bosishda qaytariladi (tasdiq so'ralmaydi), keyin tasdiq bilan
  const fresh = !!r.paid && Date.now() - new Date(r.paid.paidAt).getTime() < UNDO_MS;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {first && (
        <button className="btn-secondary btn-sm" title="Davomat boʻyicha birinchi darsi" disabled={start.isPending} onClick={() => start.mutate(first)}>
          {shortDate(first)} da boshlagan
        </button>
      )}
      <button className="btn-ghost btn-sm" onClick={onFee}>
        Narxi
      </button>
      {r.paid && fresh ? (
        <button className="btn-secondary btn-sm" disabled={unmark.isPending} onClick={() => !unmark.isPending && unmark.mutate()}>
          <Undo2 size={14} /> Bekor qilish
        </button>
      ) : r.paid ? (
        <ConfirmButton label="Toʻlov oʻchsinmi?" title="Toʻlov belgisini olib tashlash" className="btn-ghost btn-sm" onConfirm={() => unmark.mutate()}>
          <Undo2 size={14} />
        </ConfirmButton>
      ) : (
        r.state !== "FREE" && (
          <button className="btn-primary btn-sm" onClick={onPay}>
            Toʻladi
          </button>
        )
      )}
    </div>
  );
}
