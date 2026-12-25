import { PARENT_FLAG_LABELS, type AdminParentLink } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, ListPlus, Phone, ShieldCheck, Users, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Badge, ConfirmButton, Empty, Modal, NoMatch, PageHeader, SearchBox, Spinner, Chips } from "../components/ui";
import { matches } from "../lib/search";
import { api, errMsg } from "../lib/api";
import { fmtShortDateTime } from "../lib/format";
import { useToast } from "../lib/toast";

type Tab = "PENDING" | "APPROVED" | "REJECTED";
const REASONS = ["Raqam oʻquvchining oʻziniki", "Qoʻngʻiroqqa javob bermadi", "Bu odam ota-onasi emas", "Oʻquvchining boshqa akkaunti"];

export function ParentsPage() {
  const [tab, setTab] = useState<Tab>("PENDING");
  const [q, setQ] = useState("");
  const links = useQuery({ queryKey: ["parent-links", tab], queryFn: () => api.parentLinks(tab), refetchInterval: tab === "PENDING" ? 15_000 : false });
  const pending = useQuery({ queryKey: ["parent-links", "PENDING"], queryFn: () => api.parentLinks("PENDING"), enabled: tab !== "PENDING" });
  const shown = (links.data ?? []).filter((l) =>
    matches(q, l.student.name, l.student.username, l.student.phone, l.student.groupName, l.parent.name, l.parent.username, l.phone),
  );
  const pendingCount = (tab === "PENDING" ? links.data : pending.data)?.length ?? 0;

  return (
    <>
      <PageHeader
        title="Ota-onalar"
        subtitle="Oʻquvchi yuborgan havola orqali ota-ona botda oʻz raqamini ulashadi. Raqamga qoʻngʻiroq qilib, haqiqatan ota-onasi ekanini tekshiring."
        actions={
          <Link to="/students?add=phones" className="btn-secondary">
            <ListPlus size={16} /> Raqamlarni roʻyxat bilan kiritish
          </Link>
        }
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Chips
          value={tab}
          onChange={setTab}
          options={
            [
              ["PENDING", `Kutilmoqda${pendingCount ? ` (${pendingCount})` : ""}`],
              ["APPROVED", "Tasdiqlangan"],
              ["REJECTED", "Rad etilgan"],
            ] as const
          }
        />
        <SearchBox value={q} onChange={setQ} placeholder="Oʻquvchi yoki ota-ona: ism, telefon" />
      </div>
      {links.isPending && <Spinner className="text-ink-4" />}
      {links.data?.length === 0 && (
        <Empty
          Icon={Users}
          title={tab === "PENDING" ? "Tekshiriladigan soʻrov yoʻq" : "Roʻyxat boʻsh"}
          hint={tab === "PENDING" ? "Yangi soʻrovlar shu yerda paydo boʻladi." : undefined}
        />
      )}
      {!!links.data?.length && !!q.trim() && !shown.length && <NoMatch q={q} onClear={() => setQ("")} />}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {shown.map((l) => (
          <LinkCard key={l.id} link={l} />
        ))}
      </div>
    </>
  );
}

function Person({ label, name, username, phone }: { label: string; name: string; username: string | null; phone: string | null }) {
  return (
    <div className="min-w-0 flex-1 basis-[132px]">
      <p className="text-[12px] font-semibold text-ink-4">{label}</p>
      <p className="break-words font-bold sm:truncate">{name}</p>
      <p className="truncate text-xs text-ink-3">{username ? `@${username}` : "username yoʻq"}</p>
      {phone ? (
        <a href={`tel:${phone}`} className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-brand">
          <Phone size={14} /> {phone}
        </a>
      ) : (
        <p className="mt-1 text-xs text-ink-4">Raqam yoʻq</p>
      )}
    </div>
  );
}

export function LinkCard({ link }: { link: AdminParentLink }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [rejecting, setRejecting] = useState(false);
  const done = () => qc.invalidateQueries({ queryKey: ["parent-links"] });
  const remove = useMutation({
    mutationFn: () => api.deleteParentLink(link.id),
    onSuccess: () => {
      toast("Oʻchirildi");
      done();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const approve = useMutation({
    mutationFn: () => api.approveParent(link.id),
    onSuccess: () => {
      toast("Tasdiqlandi. Ota-onaga xabar yuborildi");
      done();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });

  return (
    <div className={`card p-4 ${link.flags.length && link.status === "PENDING" ? "border-red-500/20" : ""}`}>
      <div className="flex flex-wrap gap-4">
        <Person label="Oʻquvchi" name={link.student.name} username={link.student.username} phone={link.student.phone} />
        <Person label={`Ota-ona${link.relation ? ` (${link.relation})` : ""}`} name={link.parent.name} username={link.parent.username} phone={link.phone} />
      </div>
      {link.student.groupName && <p className="mt-2 text-xs text-ink-3">Guruh: {link.student.groupName}</p>}

      {link.flags.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-lg border border-red-500/20 bg-red-50 p-3 text-sm text-red-700">
          {link.flags.map((f) => (
            <li key={f} className="flex items-start gap-2">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {PARENT_FLAG_LABELS[f] ?? f}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <span className="text-xs text-ink-4">{fmtShortDateTime(link.createdAt)}</span>
        <span className="flex-1" />
        {link.status === "PENDING" ? (
          <div className="flex w-full gap-2 sm:w-auto">
            <button className="btn-danger flex-1 sm:flex-none" onClick={() => setRejecting(true)}>
              <X size={16} /> Rad etish
            </button>
            <button className="btn-primary flex-1 sm:flex-none" onClick={() => approve.mutate()} disabled={approve.isPending}>
              <Check size={16} /> Tasdiqlash
            </button>
          </div>
        ) : link.status === "APPROVED" ? (
          <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
            <Badge tone="green">
              <ShieldCheck size={11} /> {link.reviewedBy ?? ""} tasdiqlagan
            </Badge>
            <button className="btn-danger btn-sm" onClick={() => setRejecting(true)}>
              Bekor qilish
            </button>
          </div>
        ) : (
          <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
            <Badge tone="red">Rad etilgan: {link.rejectReason}</Badge>
            <button className="btn-secondary btn-sm" onClick={() => approve.mutate()} disabled={approve.isPending}>
              <Check size={14} /> Qayta tasdiqlash
            </button>
            <ConfirmButton label="Ulanish oʻchirilsinmi?" onConfirm={() => remove.mutate()}>
              Oʻchirish
            </ConfirmButton>
          </div>
        )}
      </div>
      {rejecting && <RejectModal link={link} onClose={() => setRejecting(false)} onDone={done} />}
    </div>
  );
}

function RejectModal({ link, onClose, onDone }: { link: AdminParentLink; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const reject = useMutation({
    mutationFn: () => api.rejectParent(link.id, reason),
    onSuccess: () => {
      toast("Rad etildi. Oʻquvchiga sabab yuborildi");
      onDone();
      onClose();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <Modal
      title={link.status === "APPROVED" ? "Tasdiqni bekor qilish" : "Soʻrovni rad etish"}
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            Bekor qilish
          </button>
          <button className="btn bg-red-600 text-white hover:bg-red-700" disabled={!reason.trim() || reject.isPending} onClick={() => reject.mutate()}>
            Rad etish
          </button>
        </>
      }
    >
      <p className="mb-3 text-sm text-ink-2">
        <b>{link.parent.name}</b> → <b>{link.student.name}</b>. Sabab oʻquvchiga yuboriladi.
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        {REASONS.map((r) => (
          <button
            key={r}
            className={`btn-sm btn border ${reason === r ? "border-red-500/25 bg-red-50 text-red-700" : "border-line text-ink-2"}`}
            onClick={() => setReason(r)}
          >
            {r}
          </button>
        ))}
      </div>
      <textarea className="textarea min-h-[70px]" placeholder="Yoki oʻz sababingizni yozing" value={reason} onChange={(e) => setReason(e.target.value)} />
    </Modal>
  );
}
