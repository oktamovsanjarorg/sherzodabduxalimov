import { formatSum, type AdminPayment, type PaymentStatusName } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ImageOff, MessageSquare, Phone, Receipt, RotateCcw, X } from "lucide-react";
import { useState } from "react";
import { Badge, Empty, Modal, Spinner } from "../ui";
import { LogoLoader } from "@onatili/ui/loader";
import { matches } from "../../lib/search";
import { api, errMsg } from "../../lib/api";
import { fmtDate, fmtShortDateTime } from "../../lib/format";
import { useToast } from "../../lib/toast";

const REASONS = ["Summa toʻliq emas", "Chek oʻqilmaydi", "Pul kartaga tushmagan", "Boshqa toʻlovning cheki"];
const REVOKE_REASONS = ["Xato tasdiqlangan", "Pul qaytarildi", "Pul kartaga tushmagan", "Boshqa oʻquvchiniki"];
const date = fmtDate;
const dateTime = fmtShortDateTime;

export function PaymentList({ status, q, onClearSearch }: { status: PaymentStatusName; q: string; onClearSearch: () => void }) {
  const list = useQuery({ queryKey: ["payments", status], queryFn: () => api.payments(status) });
  if (list.isPending) return <LogoLoader small className="py-24" />;
  if (!list.data?.length)
    return (
      <Empty
        Icon={Receipt}
        title={status === "PENDING" ? "Tekshiriladigan chek yoʻq" : "Roʻyxat boʻsh"}
        hint={status === "PENDING" ? "Yangi cheklar shu yerda paydo boʻladi, botga ham xabar keladi." : undefined}
      />
    );

  const needle = q.trim().toLowerCase();
  const filtered = list.data.filter((p) =>
    matches(
      q,
      p.student.name,
      p.student.username,
      p.student.phone,
      p.plan?.name,
      p.essay?.prompt,
      p.payerNote,
      p.reviewNote,
      p.reviewedBy,
      dateTime(p.createdAt),
      date(p.createdAt),
      p.amountUzs,
    ),
  );

  return (
    <>
      {needle && (
        <p className="mb-3 text-xs text-ink-3">
          {filtered.length} / {list.data.length} ta toʻlov topildi
        </p>
      )}
      {!filtered.length ? (
        <Empty
          title="Toʻlov topilmadi"
          hint={`«${q.trim()}» soʻrovi boʻyicha hech qanday toʻlov topilmadi`}
          action={
            <button className="btn-secondary btn-sm" onClick={onClearSearch}>
              Qidiruvni tozalash
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filtered.map((p) => (
            <PaymentCard key={p.id} p={p} />
          ))}
        </div>
      )}
    </>
  );
}

function ReceiptImage({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  // blob: URL keshda qoladi (qayta ochilganda qayta yuklanmaydi). Rasm kichik, xotira muammo emas.
  const img = useQuery({ queryKey: ["receipt", id], queryFn: () => api.receipt(id), staleTime: Infinity, gcTime: 10 * 60_000 });
  if (img.isPending)
    return (
      <div className="flex h-48 items-center justify-center rounded-xl bg-surface-3">
        <Spinner className="text-ink-4" />
      </div>
    );
  if (!img.data)
    return (
      <div className="flex h-24 items-center justify-center gap-2 rounded-xl bg-surface-3 text-sm text-ink-3">
        <ImageOff size={16} /> Chek yuklanmadi
      </div>
    );
  return (
    <>
      <button onClick={() => setOpen(true)} className="block w-full overflow-hidden rounded-xl bg-surface-3" title="Kattalashtirish">
        <img src={img.data} alt="Toʻlov cheki" className="mx-auto max-h-72 object-contain" />
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setOpen(false)}>
          <img src={img.data} alt="Toʻlov cheki" className="max-h-full max-w-full object-contain" />
        </div>
      )}
    </>
  );
}

export function PaymentCard({ p }: { p: AdminPayment }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [rejecting, setRejecting] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const done = () => {
    qc.invalidateQueries({ queryKey: ["payments"] });
    qc.invalidateQueries({ queryKey: ["subscriptions"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
  };
  const approve = useMutation({
    mutationFn: () => api.approvePayment(p.id),
    onSuccess: (r) => {
      toast(
        r.endsAt ? `Tasdiqlandi. Obuna ${date(r.endsAt)} gacha` : p.isGroupFee ? "Tasdiqlandi. Toʻlov belgilandi" : "Tasdiqlandi. Esse ustoz navbatiga tushdi",
      );
      done();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });

  return (
    <div className="card p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="break-words font-bold sm:truncate">{p.student.name}</p>
          <p className="truncate text-xs text-ink-3">
            {p.student.username ? `@${p.student.username}` : "username yoʻq"}
            {p.student.phone && (
              <a href={`tel:${p.student.phone}`} className="ml-2 inline-flex items-center gap-1 font-semibold text-brand">
                <Phone size={12} /> {p.student.phone}
              </a>
            )}
          </p>
        </div>
        <div className="min-w-0 max-w-[55%] shrink-0 text-right">
          <p className="whitespace-nowrap text-lg font-bold">{formatSum(p.amountUzs)} soʻm</p>
          <p className="truncate text-xs text-ink-3">
            {p.plan ? `${p.plan.name} · ${p.plan.durationDays} kun` : p.isGroupFee ? "Guruh: oylik toʻlov" : `Esse tekshiruvi: ${p.essay?.prompt ?? ""}`}
          </p>
        </div>
      </div>

      {p.hasReceipt && (
        <div className="mt-3">
          <ReceiptImage id={p.id} />
        </div>
      )}
      {p.payerNote && (
        <p className="mt-2 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm">
          <MessageSquare size={15} className="mt-0.5 shrink-0 text-ink-4" /> {p.payerNote}
        </p>
      )}
      {p.status === "PENDING" && p.activeUntil && (
        <p className="mt-2 text-xs text-ink-3">Hozir obunasi bor: {date(p.activeUntil)} gacha. Tasdiqlansa shu sanadan uzaytiriladi.</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <span className="text-xs text-ink-4">{dateTime(p.createdAt)}</span>
        <span className="flex-1" />
        {p.status === "PENDING" ? (
          <div className="flex w-full gap-2 sm:w-auto">
            <button className="btn-danger shrink-0 px-3 sm:px-4" onClick={() => setRejecting(true)}>
              <X size={16} /> Rad etish
            </button>
            <button className="btn-primary min-w-0 flex-1 sm:flex-none" onClick={() => !approve.isPending && approve.mutate()} disabled={approve.isPending}>
              <Check size={16} /> <span className="sm:hidden">Pul tushdi</span>
              <span className="hidden sm:inline">Pul tushdi, tasdiqlash</span>
            </button>
          </div>
        ) : p.status === "APPROVED" ? (
          <>
            <Badge tone="green">
              {p.hasReceipt ? "Tasdiqlangan" : (p.reviewNote ?? "Qoʻlda berilgan")}
              {p.subscription ? ` · ${date(p.subscription.endsAt)} gacha` : ""}
              {p.reviewedBy ? ` · ${p.reviewedBy}` : ""}
            </Badge>
            <button className="btn-ghost btn-sm text-red-600" onClick={() => setRevoking(true)}>
              <RotateCcw size={14} /> Bekor qilish
            </button>
          </>
        ) : (
          <Badge tone="red">Rad etilgan: {p.reviewNote}</Badge>
        )}
      </div>
      {rejecting && <RejectModal p={p} onClose={() => setRejecting(false)} onDone={done} />}
      {revoking && <RejectModal p={p} revoke onClose={() => setRevoking(false)} onDone={done} />}
    </div>
  );
}

function RejectModal({ p, revoke = false, onClose, onDone }: { p: AdminPayment; revoke?: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const reject = useMutation({
    mutationFn: () => (revoke ? api.revokePayment(p.id, reason.trim()) : api.rejectPayment(p.id, reason.trim())),
    onSuccess: () => {
      toast(revoke ? "Toʻlov bekor qilindi. Oʻquvchiga xabar yuborildi" : "Rad etildi. Oʻquvchiga sabab yuborildi");
      onDone();
      onClose();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <Modal
      title={revoke ? "Tasdiqlangan toʻlovni bekor qilish" : "Chekni rad etish"}
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            {revoke ? "Yopish" : "Bekor qilish"}
          </button>
          <button
            className="btn bg-red-600 text-white hover:bg-red-700"
            disabled={reason.trim().length < 3 || reject.isPending}
            onClick={() => reject.mutate()}
          >
            {revoke ? "Toʻlovni bekor qilish" : "Rad etish"}
          </button>
        </>
      }
    >
      <p className="mb-3 text-sm text-ink-2">
        <b>{p.student.name}</b> · {formatSum(p.amountUzs)} soʻm.{" "}
        {revoke
          ? p.isGroupFee
            ? "Shu chek bilan qoʻyilgan «Toʻladi» belgisi ham olib tashlanadi. Sabab oʻquvchiga yuboriladi."
            : p.plan
              ? "Shu toʻlov bilan ochilgan obuna yopiladi (keyingi toʻlangan obuna boʻlsa, u darhol boshlanadi). Sabab oʻquvchiga yuboriladi."
              : "Esse hali tekshirilmagan boʻlsa, ustoz navbatidan chiqadi va yana toʻlov kutadi. Sabab oʻquvchiga yuboriladi."
          : "Sabab oʻquvchiga bot orqali yuboriladi, u chekni qayta yuborishi mumkin."}
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        {(revoke ? REVOKE_REASONS : REASONS).map((r) => (
          <button
            key={r}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${reason === r ? "border-brand bg-brand-soft text-brand-dark" : "border-line text-ink-2 hover:bg-surface-2"}`}
            onClick={() => setReason(r)}
          >
            {r}
          </button>
        ))}
      </div>
      <textarea className="input min-h-[80px] py-2" placeholder="Sabab" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
    </Modal>
  );
}
