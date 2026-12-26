import {
  currentMonth,
  FOLLOW_UP_LABELS,
  formatSum,
  incomePartsLine,
  leftLine,
  monthLabel,
  monthTitle,
  otherMonthsLine,
  rangeMonths,
  rangeTitle,
  tashkentToday,
  type DebtorRow,
  type PaymentInsights as Insights,
} from "@onatili/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, BellRing, Bot, Check, ChevronRight, MessageSquare, Phone, Sparkles, TrendingUp, Wallet, X } from "lucide-react";
import { Fragment, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Badge, Spinner } from "../components/ui";
import { PayDialog } from "../components/PayDialog";
import { RestSheet } from "../components/payments/RestSheet";
import { RemindDialog } from "../components/payments/RemindDialog";
import { AiText } from "../components/AiText";
import { api, errMsg } from "../lib/api";
import { fmtDate, fmtShortDateTime } from "../lib/format";
import { useToast } from "../lib/toast";

const S1 = "#0d9488"; // tushgan
const sum = (n: number) => `${formatSum(n)} soʻm`;

/** To'lovlar tahlili: kim to'lashi kerak edi, tanlangan davr uchun qancha to'landi, prognoz, kim to'lamayapti va ular bilan ishlash */
export function PaymentInsightsView({ d, query }: { d: Insights; query: string }) {
  // Bitta oyda oy nomi bilan, uzunroq yoki yarim oyda «shu davr»
  const oneMonth = d.whole && rangeMonths(d.range).length === 1;
  const during = oneMonth ? "Shu oy" : "Shu davr";
  return (
    <div className="space-y-5">
      {d.offline.feeMissing > 0 && <FeeMissing d={d} />}
      <Headline d={d} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          label={`${during} uchun kerak`}
          value={d.whole && (d.total.expectedUzs || d.total.complete) ? sum(d.total.expectedUzs) : "—"}
          hint={
            !d.whole
              ? "Oylik butun oy uchun olinadi: toʻliq oylar tanlansa koʻrinadi"
              : d.total.complete
                ? `Guruhlar ${sum(d.offline.expectedUzs)}, online obuna ${sum(d.online.expectedUzs)}`
                : `${d.offline.feeMissing} oʻquvchi hisobga olinmadi: guruh summasi kiritilmagan`
          }
        />
        <Kpi
          label={`${oneMonth ? monthTitle(d.month) : "Shu davr"} uchun toʻlangan`}
          value={sum(d.total.collectedUzs)}
          hint={[incomePartsLine(d.income), otherMonthsLine(d.income, oneMonth ? undefined : "Bu davrda")].filter(Boolean).join(". ")}
          strong
        />
        <Kpi
          label="Qarz"
          value={d.total.complete || debt(d) > 0 ? sum(debt(d)) : "—"}
          hint={`${d.debtors.length} ta qarzdor${d.partials.length ? `, ${d.partials.length} ta qisman toʻlagan` : ""}${d.total.complete ? "" : " · summasi nomaʼlumlar qoʻshilmagan"}`}
          warn
        />
        {d.forecast && (
          <Kpi label="Prognoz: oy oxiriga" value={sum(d.forecast.endOfMonthUzs)} hint={`Keyingi oy kutilmoqda: ${sum(d.forecast.nextMonthExpectedUzs)}`} />
        )}
      </div>
      {d.offline.paidNoAmount > 0 && (
        <p className="-mt-2 flex items-start gap-1.5 text-xs text-amber-700">
          <AlertTriangle size={14} className="mt-px shrink-0" /> {d.offline.paidNoAmount} ta toʻlov summasi yozilmay belgilangan (0 soʻm). Oʻquvchi sahifasida
          «Qaytarish» qilib, summa bilan qayta belgilang.
        </p>
      )}
      {d.forecast && (
        <p className="-mt-2 text-xs text-ink-3">
          <TrendingUp size={12} className="mr-1 inline" />
          Prognoz qanday hisoblandi: {d.forecast.basis}.
        </p>
      )}

      <AiReport key={query} query={query} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title="Guruhlar" hint={`${during} uchun toʻlovlar: nechtasi toʻlagan va qancha`}>
          {d.offline.groups.length === 0 ? (
            <Calm text="Faol guruh yoʻq" />
          ) : (
            <ul className="space-y-4">
              {d.offline.groups.map((g) => (
                <GroupLine key={g.groupId} g={g} month={d.month} />
              ))}
            </ul>
          )}
          {/* Guruhlar yigʻindisi umumiy sondan kam boʻlsa, farqi shu */}
          {d.income.left.amountUzs > 0 && (
            <p className="mt-3 border-t border-line pt-3 text-xs text-ink-3">
              Hozir guruhda yoʻq (chiqarilgan, tugatgan yoki bloklangan) {d.income.left.students} oʻquvchidan: <b>{sum(d.income.left.amountUzs)}</b>. Umumiy
              songa kiradi, guruhlarga kirmaydi.
            </p>
          )}
          {d.offline.feeMissing > 0 && (
            <p className="mt-3 flex items-start gap-1.5 text-xs text-amber-700">
              <AlertTriangle size={14} className="mt-px shrink-0" /> {d.offline.feeMissing} oʻquvchining guruhida oylik summa kiritilmagan — kutilgan tushumga
              qoʻshilmadi.{" "}
              <Link to="/payments?tab=OFFLINE" className="font-bold underline">
                Kiritish
              </Link>
            </p>
          )}
        </Card>
        <Card title="Online obunalar" hint={`${during}da muddati tugaydigan obunalar: uzaytirildimi?`}>
          <div className="grid grid-cols-3 gap-2 text-center">
            <Mini label="Muddati tugaydi" value={d.online.due} />
            <Mini label="Uzaytirdi" value={d.online.renewed} />
            <Mini label="Uzaytirmadi" value={d.online.lapsed} tone={d.online.lapsed ? "text-red-700" : undefined} />
          </div>
          {d.online.pendingReceipts > 0 && (
            <Link to="/payments?tab=PENDING" className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-amber-700 hover:underline">
              <AlertTriangle size={15} /> {d.online.pendingReceipts} ta chek tasdiqlanishini kutmoqda ({sum(d.online.pendingUzs)})
            </Link>
          )}
          <p className="mt-3 text-xs text-ink-3">
            {during}da obunalardan tushgan (yangi va uzaytirilgan): {sum(d.online.collectedUzs)}
          </p>
          <p className="mt-1 text-xs text-ink-3">
            Esse tekshiruvi: {d.essays.count} ta · {sum(d.essays.collectedUzs)}
          </p>
        </Card>
      </div>

      {d.history.some((h) => (h.expectedUzs ?? 0) > 0 || (!oneMonth && h.collectedUzs > 0)) && (
        <Card
          title={rangeMonths(d.range).length > 1 ? "Oylar (guruhlar)" : "Oldingi oylar (guruhlar)"}
          hint="Har oy uchun qancha toʻlanishi kerak edi va qancha toʻlandi. Kerakli summa taxminiy: hozirgi guruh tarkibi va narxi boʻyicha"
        >
          <ul className="space-y-3">
            {d.history.map((h) => (
              <li key={h.month}>
                <Progress label={monthLabel(h.month)} got={h.collectedUzs} of={h.expectedUzs ?? 0} />
                {leftLine(h) && <p className="mt-1 text-xs text-ink-3">{leftLine(h)}</p>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card
        title={`Qarzdorlar (${d.debtors.length})`}
        hint="Eng uzoq qarzdorlar birinchi. Kim bilan gaplashganingizni yozib boring — keyingi safar koʻrinadi, AI ham hisobga oladi"
      >
        {d.debtors.length === 0 ? (
          <Calm text="Qarzdor yoʻq 🎉" />
        ) : (
          <ul className="divide-y divide-line">
            {d.debtors.map((x) => (
              <Debtor key={`${x.kind}-${x.studentId}`} x={x} month={d.month} during={during} />
            ))}
          </ul>
        )}
      </Card>
      {d.partials.length > 0 && <Partials rows={d.partials} />}
    </div>
  );
}

/** Muddati bor, lekin oyning bir qismi qolgan: Toʻlovlardagi «Qisman» bilan bir xil son */
function Partials({ rows }: { rows: DebtorRow[] }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(null);
  const refresh = () => void qc.invalidateQueries({ queryKey: ["payment-insights"] });
  return (
    <Card title={`Qisman toʻlaganlar (${rows.length})`} hint="Oyning bir qismini toʻlagan, qolgani kutilyapti">
      <ul className="divide-y divide-line">
        {rows.map((x) => (
          <li key={x.studentId} className="flex items-center gap-3 py-3">
            <Link to={`/students/${x.studentId}`} className="min-w-0 flex-1">
              <p className="break-words font-bold">{x.name}</p>
              <p className="text-xs text-ink-3">
                {x.where ?? "Guruhda"}, yana {sum(x.amountUzs)} qoldi
              </p>
            </Link>
            <button className="btn-primary btn-sm" onClick={() => setOpen(x.studentId)}>
              Qolgani
            </button>
          </li>
        ))}
      </ul>
      {open && <RestSheet studentId={open} onClose={() => setOpen(null)} onDone={refresh} />}
    </Card>
  );
}

const debt = (d: Insights) => d.offline.debtUzs + d.debtors.filter((x) => x.kind === "ONLINE").reduce((s, x) => s + x.amountUzs, 0);

/** Guruhga oylik summa kiritilmagan: hisobotlar to'liq emas. Shu yerning o'zida kiritiladi */
function FeeMissing({ d }: { d: Insights }) {
  const toast = useToast();
  const qc = useQueryClient();
  const missing = d.offline.groups.filter((g) => !g.feeUzs);
  const [vals, setVals] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: (groupId: string) => api.setGroupFee(groupId, Number((vals[groupId] ?? "").replace(/\D/g, ""))),
    onSuccess: () => {
      toast("Oylik summa saqlandi");
      qc.invalidateQueries({ queryKey: ["payment-insights"] });
      qc.invalidateQueries({ queryKey: ["stats"] });
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <section className="rounded-2xl border border-amber-500/25 bg-amber-50 p-4 sm:p-5">
      <p className="flex items-center gap-2 font-bold text-amber-900">
        <AlertTriangle size={18} /> Oylik toʻlov narxi nomaʼlum
      </p>
      <p className="mt-1 text-sm text-amber-800">
        Tariflarda oylik tarif yoʻq, shuning uchun {d.offline.feeMissing} ta oʻquvchidan qancha pul tushishi kerakligini hisoblab boʻlmayapti.{" "}
        <Link to="/billing" className="font-bold underline">
          Tariflarda oylik tarif yarating
        </Link>{" "}
        (hamma guruhga shu narx olinadi) yoki pastda guruhga alohida narx yozing.
      </p>
      <div className="mt-3 space-y-2">
        {missing.map((g) => (
          <div key={g.groupId} className="flex flex-wrap items-center gap-2">
            <span className="min-w-[160px] text-sm font-bold">
              {g.name} <span className="font-normal text-ink-3">· {g.students} oʻquvchi</span>
            </span>
            <input
              className="input h-9 w-40"
              inputMode="numeric"
              placeholder="Masalan: 300 000"
              value={vals[g.groupId] ?? ""}
              onChange={(e) => setVals({ ...vals, [g.groupId]: e.target.value })}
            />
            <span className="text-sm text-ink-3">soʻm / oy</span>
            <button
              className="btn-primary btn-sm h-9"
              disabled={save.isPending || !Number((vals[g.groupId] ?? "").replace(/\D/g, ""))}
              onClick={() => save.mutate(g.groupId)}
            >
              <Check size={14} /> Saqlash
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

function Headline({ d }: { d: Insights }) {
  const o = d.offline;
  const parts: ReactNode[] = [];
  if (o.students)
    parts.push(
      <Fragment key="o">
        Guruhlarda {o.students} ta oʻquvchi: <b>{o.paid} tasi</b> toʻlagan,{o.partial > 0 && ` ${o.partial} tasi qisman toʻlagan,`} {o.waiting} tasi kutilmoqda,{" "}
        <b>{o.debtors} tasi</b> qarzdor
        {o.free > 0 && `, ${o.free} tasi bepul`}
        {o.noStart > 0 && `, ${o.noStart} tasining sanasi yoʻq`}
      </Fragment>,
    );
  if (d.online.due)
    parts.push(
      <Fragment key="n">
        {d.online.due} ta online obunadan <b>{d.online.renewed} tasi</b> uzaytirildi
      </Fragment>,
    );
  const pct = d.total.percent ?? 0;
  const planned = d.total.plannedCollectedUzs;
  // Oyning qancha qismi oʻtgani faqat joriy oyda maʼnoli
  const running = !!d.forecast && d.day < d.daysInMonth;
  const timePct = Math.round((d.day / d.daysInMonth) * 100);
  return (
    <section className="card p-4 sm:p-5">
      <p className="text-[12px] font-semibold text-ink-4">{rangeTitle(d.range, tashkentToday())}</p>
      <p className="mt-1 text-lg font-bold leading-snug sm:text-xl">
        {parts.length
          ? parts.map((p, i) => (
              <Fragment key={i}>
                {i > 0 && ", "}
                {p}
              </Fragment>
            ))
          : "Bu davrda toʻlashi kerak boʻlgan oʻquvchi yoʻq"}
        .
      </p>
      {d.total.expectedUzs > 0 && (
        <div className="mt-3">
          <div className="relative h-3 overflow-hidden rounded-full bg-surface-3">
            <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: S1 }} />
            {/* Oyning qancha qismi o'tgani: shu chiziqdan orqada bo'lsa — to'lovlar kechikmoqda */}
            {running && <div className="absolute inset-y-0 w-0.5 bg-slate-500" style={{ left: `${timePct}%` }} title={`Oyning ${timePct}% i oʻtdi`} />}
          </div>
          <p className="mt-1.5 text-xs text-ink-3">
            {sum(planned)} / {sum(d.total.expectedUzs)} · {pct}% toʻlangan
            {running ? ` · oyning ${timePct}% i oʻtdi (kulrang chiziq)` : ""}
          </p>
        </div>
      )}
    </section>
  );
}

function GroupLine({ g, month }: { g: Insights["offline"]["groups"][number]; month: string }) {
  const [reminding, setReminding] = useState(false);
  return (
    <li>
      <Progress label={`${g.name} · ${g.paid}/${g.students} toʻlagan`} got={g.collectedUzs} of={g.expectedUzs} />
      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
        <span className="text-ink-3">{g.feeUzs ? `Oylik: ${sum(g.feeUzs)}` : "Oylik summa kiritilmagan"}</span>
        {g.waiting > 0 && <span className="text-ink-3">{g.waiting} tasi kutilmoqda</span>}
        {g.debtors > 0 && month === currentMonth() && (
          <button className="tap inline-flex items-center gap-1 font-bold text-brand hover:underline" onClick={() => setReminding(true)}>
            <BellRing size={13} /> {g.debtors} qarzdorga eslatish
          </button>
        )}
        {reminding && <RemindDialog groupId={g.groupId} onClose={() => setReminding(false)} />}
      </div>
    </li>
  );
}

function Debtor({ x, month, during }: { x: DebtorRow; month: string; during: string }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [form, setForm] = useState<null | "CALL" | "PROMISE" | "REASON">(null);
  const [note, setNote] = useState("");
  const [date, setDate] = useState("");
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["payment-insights"] });
    qc.invalidateQueries({ queryKey: ["stats"] });
  };
  const add = useMutation({
    mutationFn: () => api.addFollowUp({ studentId: x.studentId, month, kind: form!, note: note.trim() || null, promisedAt: form === "PROMISE" ? date : null }),
    onSuccess: () => {
      toast("Yozib qoʻyildi");
      setForm(null);
      setNote("");
      setDate("");
      refresh();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const [paying, setPaying] = useState(false);
  const del = useMutation({ mutationFn: (id: string) => api.removeFollowUp(id), onSuccess: refresh, onError: (e) => toast(errMsg(e), "error") });
  const promise = x.followUps.find((f) => f.kind === "PROMISE");
  const promiseLate = promise?.promisedAt && promise.promisedAt < new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <Link to={`/students/${x.studentId}`} className="min-w-0 flex-1 basis-56">
          <p className="flex items-center gap-1 font-bold">
            {x.name} <ChevronRight size={14} className="text-ink-5" />
          </p>
          <p className="text-xs text-ink-3">
            {x.where ?? (x.kind === "OFFLINE" ? "Guruhda" : "Online")}, {x.amountUzs ? sum(x.amountUzs) : "oylik summa kiritilmagan"}
          </p>
        </Link>
        <div className="flex flex-wrap items-center gap-1">
          <Badge tone={x.overdue.days > 14 ? "red" : "amber"}>
            {x.kind === "OFFLINE" ? `toʻlov kunidan ${x.overdue.days} kun oʻtdi` : `obuna tugaganiga ${x.overdue.days} kun`}
          </Badge>
          {x.attended !== null && x.attended > 0 && <Badge tone="blue">darsga {x.attended} marta keldi</Badge>}
          {x.attended === 0 && <Badge>{during.toLowerCase()}da darsga kelmagan</Badge>}
          {x.idleDays !== null && x.idleDays >= 7 && <Badge>{x.idleDays} kundan beri ilovaga kirmagan</Badge>}
          {x.pendingReceipt && <Badge tone="green">chek yubordi — tasdiqlang</Badge>}
          {promise && (
            <Badge tone={promiseLate ? "red" : "green"}>{promiseLate ? "vaʼda muddati oʻtdi" : `${fmtDate(promise.promisedAt!)} gacha toʻlaydi`}</Badge>
          )}
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        {x.parent ? (
          <span className="text-ink-2">
            Ota-ona: <b>{x.parent.name}</b>{" "}
            {x.parent.phone && (
              <a href={`tel:${x.parent.phone}`} className="inline-flex items-center gap-0.5 font-bold text-brand">
                <Phone size={12} /> {x.parent.phone}
              </a>
            )}
          </span>
        ) : (
          <span className="text-amber-700">Ota-ona ulanmagan</span>
        )}
        {x.phone && (
          <a href={`tel:${x.phone}`} className="inline-flex items-center gap-0.5 font-bold text-ink-2">
            <Phone size={12} /> oʻquvchi {x.phone}
          </a>
        )}
      </div>

      {x.followUps.length > 0 && (
        <ul className="mt-2 space-y-1 border-l-2 border-line pl-3">
          {x.followUps.map((f) => (
            <li key={f.id} className="flex items-start gap-2 text-xs text-ink-2">
              {f.kind === "BOT" ? <Bot size={13} className="mt-px shrink-0 text-ink-4" /> : <MessageSquare size={13} className="mt-px shrink-0 text-ink-4" />}
              <span className="min-w-0 flex-1">
                <b>{FOLLOW_UP_LABELS[f.kind]}</b>
                {f.promisedAt ? ` (${fmtDate(f.promisedAt)} gacha)` : ""}
                {f.note ? `: ${f.note}` : ""}{" "}
                <span className="text-ink-4">
                  · {fmtShortDateTime(f.createdAt)}
                  {f.by ? ` · ${f.by}` : ""}
                </span>
              </span>
              {f.kind !== "BOT" && (
                <button className="text-ink-5 hover:text-red-600" aria-label="Oʻchirish" onClick={() => del.mutate(f.id)}>
                  <X size={13} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {form ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-surface-2 p-2">
          <b className="text-xs">{FOLLOW_UP_LABELS[form]}:</b>
          {form === "PROMISE" && <input type="date" className="input h-8 w-40" value={date} onChange={(e) => setDate(e.target.value)} />}
          <input
            className="input h-8 min-w-0 flex-1 basis-48"
            placeholder={
              form === "REASON" ? "Masalan: oilaviy qiyinchilik, keyingi oy toʻlaydi" : form === "CALL" ? "Nima dedi? (ixtiyoriy)" : "Izoh (ixtiyoriy)"
            }
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
          />
          <button
            className="btn-primary btn-sm h-8"
            disabled={add.isPending || (form === "PROMISE" && !date) || (form === "REASON" && !note.trim())}
            onClick={() => add.mutate()}
          >
            <Check size={14} /> Saqlash
          </button>
          <button className="btn-ghost btn-sm h-8" onClick={() => setForm(null)}>
            Yopish
          </button>
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button className="btn-secondary btn-sm h-8" onClick={() => setForm("CALL")}>
            <Phone size={13} /> Qoʻngʻiroq qildim
          </button>
          <button className="btn-secondary btn-sm h-8" onClick={() => setForm("PROMISE")}>
            Vaʼda berdi
          </button>
          <button className="btn-secondary btn-sm h-8" onClick={() => setForm("REASON")}>
            Sababi
          </button>
          {x.kind === "OFFLINE" && (
            <button className="btn-primary btn-sm h-8" onClick={() => setPaying(true)}>
              <Check size={13} /> Toʻladi
            </button>
          )}
          {x.kind === "ONLINE" && (
            <Link to="/payments?tab=SUBS" className="btn-secondary btn-sm h-8">
              Obuna berish
            </Link>
          )}
        </div>
      )}
      {paying && <PayDialog studentId={x.studentId} onClose={() => setPaying(false)} onDone={refresh} />}
    </li>
  );
}

/** AI xulosa: tugma bosilganda tayyorlanadi (ismlar AI'ga yuborilmaydi) */
function AiReport({ query }: { query: string }) {
  const toast = useToast();
  const [report, setReport] = useState<{ text: string; generatedAt: string } | null>(null);
  const gen = useMutation({ mutationFn: () => api.paymentAi(query), onSuccess: setReport, onError: (e) => toast(errMsg(e), "error") });
  return (
    <section className="rounded-2xl border border-violet-200 bg-violet-50 p-4 sm:p-5">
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

// ---------------- Bo'laklar ----------------

function Kpi({ label, value, hint, strong, warn }: { label: string; value: string; hint: string; strong?: boolean; warn?: boolean }) {
  return (
    <div className="card p-4">
      <p className="flex items-center gap-1.5 text-xs font-bold text-ink-3">
        <Wallet size={13} /> {label}
      </p>
      <p className={`mt-1 text-2xl font-bold tracking-tight ${strong ? "text-brand-light" : warn ? "text-red-700" : ""}`}>{value}</p>
      <p className="mt-0.5 text-xs text-ink-3">{hint}</p>
    </div>
  );
}

function Card({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="card p-4 sm:p-5">
      <h2 className="font-bold">{title}</h2>
      <p className="mb-4 mt-0.5 text-xs text-ink-3">{hint}</p>
      {children}
    </section>
  );
}

function Calm({ text }: { text: string }) {
  return <p className="rounded-lg bg-surface-2 px-3 py-4 text-center text-sm text-ink-3">{text}</p>;
}

function Mini({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-lg bg-surface-2 px-2 py-2">
      <p className={`text-xl font-bold ${tone ?? ""}`}>{value}</p>
      <p className="text-[11px] text-ink-3">{label}</p>
    </div>
  );
}

function Progress({ label, got, of }: { label: string; got: number; of: number }) {
  const pct = of ? Math.round((got / of) * 100) : null;
  return (
    <div>
      <div className="mb-1 flex flex-wrap items-baseline gap-x-2 text-sm sm:flex-nowrap">
        {/* Telefonda nom alohida qatorda: summa yonida «Du-C…» boʻlib qisqarib qolardi */}
        <span className="min-w-0 basis-full break-words font-semibold first-letter:uppercase sm:flex-1 sm:basis-0">{label}</span>
        <span className="flex-1 text-xs text-ink-3 sm:flex-none">
          {formatSum(got)} / {of ? formatSum(of) : "—"}
        </span>
        <span className="w-11 text-right font-bold">{pct === null ? "—" : `${pct}%`}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-3">
        <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct ?? 0)}%`, background: S1 }} />
      </div>
    </div>
  );
}
