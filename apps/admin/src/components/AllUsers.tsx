import { ROLE_LABELS, type AdminGroup, type AdminUserRow } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Clock, GraduationCap, Trash2, Wallet } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { PayDialog } from "./PayDialog";
import { api, errMsg } from "../lib/api";
import { fmtDate } from "../lib/format";
import { can } from "../lib/session";
import { useToast } from "../lib/toast";
import { Badge, ConfirmButton, Empty, Modal, Spinner, Avatar } from "./ui";

const ONLINE = "__online";
const STEPS = [
  { key: "TEACHER", label: "ustoz" },
  { key: "PARENT", label: "ota-ona" },
  { key: "PAYMENT", label: "toʻlov" },
] as const;

/** To'liq ochilish qadamlari: bajarilgani yashil, kutilayotgani kulrang */
function Steps({ u }: { u: AdminUserRow }) {
  // To'lov qadami faqat egaga ko'rinadi (yordamchida paid = null)
  const steps = STEPS.filter((st) => st.key !== "PAYMENT" || u.paid !== null);
  return (
    <span className="inline-flex items-center gap-1" title="Toʻliq ochilish uchun: ustoz tasdigʻi, ota-ona ulanishi, toʻlov">
      {steps.map((st) => {
        const wait = u.waiting.includes(st.key);
        return (
          <span
            key={st.key}
            className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold ${wait ? "bg-surface-3 text-ink-3" : "bg-emerald-50 text-emerald-700"}`}
          >
            {wait ? <Clock size={11} /> : <Check size={11} strokeWidth={3} />} {st.label}
          </span>
        );
      })}
    </span>
  );
}

/** O'quvchilar → Hammasi: botga kirgan har bir kishi, umumiy holati va tezkor amallar. Davomat va boshqalar guruh ichida */
export function AllUsers({ q, groups }: { q: string; groups: AdminGroup[] }) {
  const users = useQuery({ queryKey: ["users", q], queryFn: () => api.users(q), placeholderData: (p) => p });
  if (users.isPending) return <Spinner className="text-ink-4" />;
  if (!users.data?.length)
    return (
      <Empty
        Icon={GraduationCap}
        title={q ? "Topilmadi" : "Hali hech kim kirmagan"}
        hint={q ? undefined : "Botda /start bosgan har bir kishi shu yerda koʻrinadi."}
      />
    );
  return (
    <>
      <p className="mb-2 text-xs text-ink-3">{users.data.length} ta foydalanuvchi</p>
      <div className="card divide-y divide-line">
        {users.data.map((u) => (
          <Row key={u.userId} u={u} groups={groups} />
        ))}
      </div>
    </>
  );
}

function Row({ u, groups }: { u: AdminUserRow; groups: AdminGroup[] }) {
  const money = can("PAYMENTS");
  const toast = useToast();
  const qc = useQueryClient();
  const [paying, setPaying] = useState(false);
  const refresh = () => {
    for (const k of ["users", "newcomers", "roster", "groups", "dashboard"]) qc.invalidateQueries({ queryKey: [k] });
  };
  const onError = (e: unknown) => toast(errMsg(e), "error");
  const accept = useMutation({
    mutationFn: (groupId: string | null) => api.acceptStudent(u.studentId!, groupId),
    onSuccess: refresh,
    onError,
  });
  const [payOffline, setPayOffline] = useState(false);
  const del = useMutation({
    mutationFn: () => api.deleteStudent(u.studentId!, true),
    onSuccess: () => {
      toast("Oʻchirildi. Oʻchirilganlardan 30 kun ichida tiklash mumkin");
      refresh();
    },
    onError,
  });
  const student = u.role === "STUDENT" && !!u.studentId;
  const busy = accept.isPending;
  const contact = [u.group?.name, u.phone, u.username && `@${u.username}`, `kirgan: ${fmtDate(u.firstSeenAt)}`].filter(Boolean).join(" · ");

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
      <Avatar name={u.name} />
      <div className="min-w-0 flex-1 sm:basis-0">
        {student ? (
          <Link to={`/students/${u.studentId}`} className="block truncate font-semibold hover:underline">
            {u.name}
          </Link>
        ) : (
          <p className="truncate font-semibold">{u.name}</p>
        )}
        <p className="truncate text-xs text-ink-3">{contact}</p>
        {u.children.length > 0 && <p className="truncate text-xs text-ink-3">Farzandi: {u.children.join(", ")}</p>}
      </div>
      <div className="flex basis-full flex-wrap items-center gap-1 pl-[52px] sm:basis-auto sm:pl-0">
        {u.blocked && <Badge tone="red">bloklangan</Badge>}
        {!u.telegramLinked && <Badge tone="amber">botga kirmagan</Badge>}
        {!student ? <Badge tone="blue">{ROLE_LABELS[u.role]}</Badge> : u.full ? <Badge tone="green">toʻliq ochiq</Badge> : <Steps u={u} />}
      </div>
      {student && (
        <div className="flex max-w-full items-center gap-2 pl-[52px] sm:pl-0">
          {u.waiting.includes("TEACHER") ? (
            // Tasdiqlash bitta tugma: online yoki darhol guruhga
            <select
              className="btn-primary btn-sm h-10 w-auto min-w-0 max-w-full cursor-pointer appearance-none px-4 text-[16px] sm:h-9 sm:text-sm"
              aria-label="Tasdiqlash"
              disabled={busy}
              value=""
              onChange={(e) => e.target.value && accept.mutate(e.target.value === ONLINE ? null : e.target.value)}
            >
              <option value="">✓ Tasdiqlash…</option>
              <option value={ONLINE}>Online oʻquvchi (guruhsiz)</option>
              {groups
                .filter((g) => g.isActive)
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    Guruh: {g.name}
                  </option>
                ))}
            </select>
          ) : (
            money &&
            !u.paid && (
              <button className="btn-secondary btn-sm h-9" disabled={busy} onClick={() => (u.group ? setPayOffline(true) : setPaying(true))}>
                <Wallet size={14} /> Pul toʻladi
              </button>
            )
          )}
        </div>
      )}
      {/* O'quvchi kartasida ism yozib o'chiriladi; ota-onada natija va to'lov yo'q */}
      {can("STUDENT_ACCESS") && u.role === "PARENT" && u.studentId && (
        <ConfirmButton label="Oʻchirilsinmi?" onConfirm={() => del.mutate()}>
          <Trash2 size={14} />
        </ConfirmButton>
      )}
      {paying && <PlanModal u={u} onClose={() => setPaying(false)} onDone={refresh} />}
      {payOffline && u.studentId && <PayDialog studentId={u.studentId} onClose={() => setPayOffline(false)} onDone={refresh} />}
    </div>
  );
}

/** Guruhsiz o'quvchi: to'lov tarif orqali obuna sifatida yoziladi */
function PlanModal({ u, onClose, onDone }: { u: AdminUserRow; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const plans = useQuery({ queryKey: ["plans"], queryFn: api.plans });
  const grant = useMutation({
    mutationFn: (planId: string) => api.grantSubscription({ userId: u.userId, planId, note: "Pul toʻladi deb belgilandi" }),
    onSuccess: () => {
      toast("Obuna berildi");
      onDone();
      onClose();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const active = plans.data?.filter((p) => p.isActive) ?? [];
  return (
    <Modal title={`${u.name}: tarifni tanlang`} onClose={onClose}>
      <p className="mb-3 text-sm text-ink-3">Oʻquvchi guruhda emas, shuning uchun toʻlov obuna sifatida yoziladi. Guruhda oʻqisa, avval guruhga qoʻshing.</p>
      {plans.isPending && <Spinner className="text-ink-4" />}
      {plans.data && !active.length && <Empty title="Faol tarif yoʻq" hint="Avval Tariflar boʻlimida tarif qoʻshing." />}
      <div className="space-y-2">
        {active.map((p) => (
          <button key={p.id} className="btn-secondary w-full justify-between" disabled={grant.isPending} onClick={() => grant.mutate(p.id)}>
            <span>{p.name}</span>
            <span className="text-xs text-ink-3">{p.priceUzs.toLocaleString("ru-RU")} soʻm</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
