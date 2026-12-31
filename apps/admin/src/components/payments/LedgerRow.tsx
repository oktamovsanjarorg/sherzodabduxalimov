import {
  alsoRest,
  dayWith,
  formatMoney,
  formatPhone,
  ledgerStatus,
  monthTitle,
  restTotal,
  shortDate,
  tashkentToday,
  type FinishedStudent,
  type StatusTone,
} from "@onatili/shared";
import { Button, cx } from "@onatili/ui";
import { useMutation } from "@tanstack/react-query";
import { Undo2 } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { api, errMsg } from "../../lib/api";
import { R } from "../../lib/routes";
import { useToast } from "../../lib/toast";
import { ConfirmButton } from "../ui";
import type { LedgerItem } from "./useLedger";
import { useRestKind } from "./useRestKind";

const UNDO_MS = 60_000;
const TONE: Record<StatusTone, string> = { bad: "text-ds-pen", warn: "text-ds-gold", ok: "text-ds-brand-ink", mute: "text-ds-ink2" };
/** Keng ekranda jadval: ism, guruh, holat, telefon, amallar. Sarlavha qatori ham shu ustunlar bilan */
const COLS = "xl:grid xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.4fr)_150px_272px] xl:items-center xl:gap-3";

export function LedgerHead() {
  return (
    <div aria-hidden="true" className={cx("hidden px-4 pb-2 pt-1 text-ds-xs text-ds-ink2", COLS)}>
      <span>Oʻquvchi</span>
      <span>Guruh</span>
      <span>Holati</span>
      <span>Telefon</span>
      <span />
    </div>
  );
}

/** Umumiy qator: telefonda uch qator matn va tugmalar (tor ekranda tugmalar ostida), kompyuterda jadval qatori */
function RowShell(p: { studentId: string; name: string; group: string; status: ReactNode; phone: string | null; children: ReactNode }) {
  return (
    <li className={cx("flex items-center gap-2 border-t border-ds-line px-4 py-3 first:border-t-0 max-[374px]:flex-wrap xl:py-2.5 xl:first:border-t", COLS)}>
      <div className="min-w-0 flex-1 max-[374px]:basis-full xl:contents">
        <Link to={R.student(p.studentId)} className="block break-words font-[550] leading-[1.35] hover:underline">
          {p.name}
        </Link>
        <span className="block break-words text-ds-sm text-ds-ink2">{p.group}</span>
        <span className="block min-w-0 text-ds-sm">{p.status}</span>
      </div>
      <span className="hidden whitespace-nowrap text-ds-sm xl:block">
        {p.phone && (
          <a href={`tel:${p.phone}`} data-button="" className="hover:underline">
            {formatPhone(p.phone)}
          </a>
        )}
      </span>
      <div className="flex flex-none flex-wrap items-center gap-2 max-[374px]:w-full max-[374px]:[&>button]:flex-1 xl:justify-end">{p.children}</div>
    </li>
  );
}

interface Actions {
  onRest: () => void;
  onPay: () => void;
  onNotPaid: () => void;
  onFee: () => void;
  onChanged: () => void;
}

/** Guruh roʻyxatidagi bitta oʻquvchi: holati bitta gapda va shu yerdagi amallar */
export function LedgerRow({ r, month, isCurrent, partial, ...a }: { r: LedgerItem; month: string; isCurrent: boolean; partial: boolean } & Actions) {
  return (
    <RowShell
      studentId={r.studentId}
      name={r.name}
      group={r.ownFeeUzs ? `${r.groupName}, narxi ${formatMoney(r.ownFeeUzs)}` : r.groupName}
      phone={r.phone}
      status={partial ? <PartialStatus r={r} month={month} /> : <Status r={r} />}
    >
      {partial ? <PartialButtons r={r} onRest={a.onRest} onChanged={a.onChanged} /> : <RowButtons r={r} month={month} isCurrent={isCurrent} {...a} />}
    </RowShell>
  );
}

function Status({ r }: { r: LedgerItem }) {
  const st = ledgerStatus(r, tashkentToday());
  const rest = alsoRest(restTotal(r.partials));
  return (
    <>
      <span className={cx("block", TONE[st.tone])}>{st.text}</span>
      {r.paid && (
        <span className="block break-words text-ds-ink2">
          {r.paid.parts.map((x) => `${formatMoney(x.amountUzs)}, ${dayWith(x.paidOn, "da")}`).join(" va ")}
          {r.paid.note ? `, ${r.paid.note}` : ""}
        </span>
      )}
      {rest && <span className="block text-ds-gold">{rest}</span>}
    </>
  );
}

/** «300 000 soʻm toʻladi, 8-dekabr» va «Yana 200 000 soʻm qoldi». Bir necha oyi qolgan boʻlsa har biri */
function PartialStatus({ r, month }: { r: LedgerItem; month: string }) {
  return r.partials.map((x) => (
    <span key={x.month} className="block break-words">
      <span className="block text-ds-ink2">{x.money.map((m) => `${formatMoney(m.amountUzs)} toʻladi, ${dayWith(m.paidOn, "")}`).join("; ")}</span>
      <span className="block font-semibold text-ds-gold">
        {x.month === month ? "Yana" : `${monthTitle(x.month)}dan yana`} {formatMoney(x.restUzs)} qoldi
      </span>
    </span>
  ));
}

function PartialButtons({ r, onRest, onChanged }: { r: LedgerItem; onRest: () => void; onChanged: () => void }) {
  const old = r.partials.find((x) => !x.confirmed);
  const kind = useRestKind(r.studentId, old ?? { month: "", confirmed: false }, onChanged);
  return (
    // Telefonda ikki tugma ustma-ust turadi: yonma-yon boʻlsa matnga joy qolmaydi
    <div className="flex flex-col gap-2 max-[374px]:w-full max-[374px]:flex-row max-[374px]:[&>button]:flex-1 xl:flex-row-reverse">
      <Button size="sm" className="!px-3" onClick={onRest}>
        Qolgani
      </Button>
      {old && (
        <Button size="sm" variant="sec" className="whitespace-nowrap !px-3" disabled={kind.isPending} onClick={() => kind.mutate("DISCOUNT")}>
          Chegirma edi
        </Button>
      )}
    </div>
  );
}

function RowButtons({
  r,
  month,
  isCurrent,
  onPay,
  onNotPaid,
  onFee,
  onChanged,
}: { r: LedgerItem; month: string; isCurrent: boolean } & Omit<Actions, "onRest">) {
  const toast = useToast();
  const onError = (e: unknown) => toast(errMsg(e), "error");
  const unmark = useMutation({
    mutationFn: (o: { whole?: boolean; own?: boolean }) => api.unmarkOffline(r.studentId, r.paid?.month ?? month, o),
    onSuccess: () => (toast("Toʻlov belgisi olib tashlandi"), onChanged()),
    onError,
  });
  const start = useMutation({
    mutationFn: (startedOn: string) => api.updateStudent(r.studentId, { startedOn }),
    onSuccess: () => (toast("Boshlagan sana saqlandi"), onChanged()),
    onError,
  });
  const first = r.state === "NO_START" ? r.firstLesson : null;
  // Xato bosilgan bo'lsa: 1 daqiqa ichida bir bosishda qaytariladi (tasdiq so'ralmaydi), keyin tasdiq bilan
  const fresh = !!r.paid && Date.now() - new Date(r.paid.paidAt).getTime() < UNDO_MS;
  return (
    <>
      {/* Telefonda narx oʻquvchi kartasida */}
      <Button size="sm" variant="sec" className="max-xl:hidden" onClick={onFee}>
        Narxi
      </Button>
      {r.paid && fresh && (
        <Button size="sm" variant="sec" disabled={unmark.isPending} onClick={() => unmark.mutate({ whole: true, own: true })}>
          <Undo2 size={16} aria-hidden="true" /> Bekor qilish
        </Button>
      )}
      {r.paid && !fresh && (
        <ConfirmButton
          label="Toʻlov oʻchsinmi?"
          title="Toʻlov belgisini olib tashlash"
          className="grid size-10 place-items-center rounded-ds-ctl text-ds-ink2 hover:bg-ds-soft"
          onConfirm={() => unmark.mutate({})}
        >
          <Undo2 size={17} aria-hidden="true" />
        </ConfirmButton>
      )}
      {!r.paid && r.state !== "FREE" && (
        <>
          {first ? (
            <Button size="sm" variant="sec" className="!px-3" title="Davomatdagi birinchi darsi" disabled={start.isPending} onClick={() => start.mutate(first)}>
              {shortDate(first)} da boshlagan
            </Button>
          ) : (
            isCurrent && (
              <Button size="sm" variant="sec" className="!px-2.5" onClick={onNotPaid}>
                Toʻlamadi
              </Button>
            )
          )}
          <Button size="sm" className="!px-2.5" onClick={onPay}>
            Toʻladi
          </Button>
        </>
      )}
    </>
  );
}

/** «Arxiv» roʻyxati qatori: oldingi guruhi va qaytarish */
export function FinishedRow({ s, onChanged }: { s: FinishedStudent; onChanged: () => void }) {
  const toast = useToast();
  const restore = useMutation({
    mutationFn: () => api.restoreStudent(s.studentId),
    onSuccess: (r) => (toast(`${s.name} ${r.groupName} guruhiga qaytdi`), onChanged()),
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <RowShell
      studentId={s.studentId}
      name={s.name}
      group={s.groupName ?? "Guruhi oʻchirilgan"}
      phone={s.phone}
      status={<span className="text-ds-ink2">{dayWith(tashkentToday(new Date(s.finishedAt).getTime()), "da")} arxivga oʻtgan</span>}
    >
      <Button size="sm" variant="sec" disabled={restore.isPending} onClick={() => restore.mutate()}>
        Qaytarish
      </Button>
    </RowShell>
  );
}
