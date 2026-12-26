import { type AdminSubscription, dayWith, tashkentToday } from "@onatili/shared";
import { Button, Chips, Sheet } from "@onatili/ui";
import { LogoLoader } from "@onatili/ui/loader";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, errMsg } from "../../lib/api";
import { fmtDate as date } from "../../lib/format";
import { matches } from "../../lib/search";
import { useToast } from "../../lib/toast";
import { Badge, ConfirmButton, Empty } from "../ui";
import { type Debtor, NotPaidSheet } from "./NotPaidSheet";
import { SheetTitle } from "./SheetTitle";

const lapsedDebtor = (s: AdminSubscription): Debtor => ({
  studentId: s.student.studentId ?? "",
  name: s.student.name,
  phone: s.student.phone,
  owes: [`${s.planName}: obunasi ${dayWith(tashkentToday(Date.parse(s.endsAt)), "da")} tugagan`],
  sum: null,
  lastPromise: null,
  inGroup: false,
});

/** Online obunalar: faol, tugayotgan va uzaytirmaganlar */
export function Subscribers({ q, onClearSearch }: { q: string; onClearSearch: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [view, setView] = useState<"all" | "soon" | "lapsed">("all");
  const [notPaid, setNotPaid] = useState<Debtor | null>(null);
  const [asking, setAsking] = useState<AdminSubscription | null>(null);
  const subs = useQuery({ queryKey: ["subscriptions"], queryFn: api.subscriptions });
  const cancel = useMutation({
    mutationFn: (d: { id: string; money?: boolean }) => api.cancelSubscription(d.id, d.money),
    onSuccess: (r) => {
      toast(r.money ? "Obuna va toʻlovi bekor qilindi" : "Obuna bekor qilindi");
      setAsking(null);
      for (const key of ["subscriptions", "payments", "stats", "payment-insights", "month-income"]) void qc.invalidateQueries({ queryKey: [key] });
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  if (subs.isPending) return <LogoLoader small className="py-24" />;
  const soon = Date.now() + 7 * 86_400_000;
  // Bir o'quvchining ketma-ket obunalaridan oxirgisi "tugash sanasi" hisoblanadi
  const lastEnd = new Map<string, number>();
  for (const s of subs.data?.active ?? []) lastEnd.set(s.student.id, Math.max(lastEnd.get(s.student.id) ?? 0, new Date(s.endsAt).getTime()));
  const base =
    view === "lapsed"
      ? (subs.data?.lapsed ?? [])
      : (subs.data?.active ?? []).filter((s) => {
          const end = lastEnd.get(s.student.id) ?? 0;
          return view === "all" || (end <= soon && new Date(s.endsAt).getTime() === end);
        });
  const needle = q.trim();
  const rows = base.filter((s) => matches(q, s.student.name, s.student.username, s.student.phone, s.planName));
  const soonCount = [...lastEnd.values()].filter((t) => t <= soon).length;
  return (
    <>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Chips
          label="Obuna holati"
          value={view}
          onChange={setView}
          className="-mx-4 px-4 sm:mx-0 sm:px-0"
          options={[
            { value: "all", label: "Faol", count: lastEnd.size },
            { value: "soon", label: "7 kunda tugaydi", count: soonCount },
            { value: "lapsed", label: "Uzaytirmagan", count: subs.data?.lapsed.length ?? 0 },
          ]}
        />
        {needle && (
          <span className="text-xs text-ink-3">
            {rows.length} / {base.length} ta obuna topildi
          </span>
        )}
      </div>
      <p className="mb-2 text-xs text-ink-3">
        {view === "lapsed"
          ? "Soʻnggi 30 kunda obunasi tugagan va uzaytirmagan oʻquvchilar. Ularga qoʻngʻiroq qilib eslatish mumkin."
          : "Bot oʻquvchiga obuna tugashiga 3 kun va 1 kun qolganda hamda tugagan kuni avtomatik eslatadi."}
      </p>
      {!rows.length ? (
        <Empty
          title={needle ? "Obuna topilmadi" : view === "lapsed" ? "Uzaytirmagan oʻquvchi yoʻq" : "Roʻyxat boʻsh"}
          hint={needle ? `«${q.trim()}» soʻrovi boʻyicha hech qanday obuna topilmadi` : undefined}
          action={
            needle ? (
              <button className="btn-secondary btn-sm" onClick={onClearSearch}>
                Qidiruvni tozalash
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="card divide-y divide-line">
          {rows.map((s: AdminSubscription) => (
            <div key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-[1_1_200px]">
                <p className="break-words font-semibold">{s.student.name}</p>
                <p className="break-words text-xs text-ink-3">
                  {s.student.username ? `@${s.student.username} · ` : ""}
                  {s.planName}
                  {s.student.phone && (
                    <a href={`tel:${s.student.phone}`} className="ml-2 whitespace-nowrap font-semibold text-brand">
                      {s.student.phone}
                    </a>
                  )}
                </p>
              </div>
              {view === "lapsed" ? (
                <>
                  <Badge tone="red">{date(s.endsAt)} da tugagan</Badge>
                  {s.student.studentId && (
                    <Button size="sm" variant="sec" onClick={() => setNotPaid(lapsedDebtor(s))}>
                      Toʻlamadi
                    </Button>
                  )}
                </>
              ) : (
                <>
                  <Badge tone={new Date(s.endsAt).getTime() < soon ? "amber" : "green"}>
                    {new Date(s.startsAt).getTime() > Date.now() ? `${date(s.startsAt)} dan ` : ""}
                    {date(s.endsAt)} gacha
                  </Badge>
                  {s.asksMoney ? (
                    <button className="btn-danger btn-sm" onClick={() => setAsking(s)}>
                      Bekor qilish
                    </button>
                  ) : (
                    <ConfirmButton label="Obuna bekor qilinsinmi?" onConfirm={() => cancel.mutate({ id: s.id })}>
                      Bekor qilish
                    </ConfirmButton>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      )}
      {notPaid && <NotPaidSheet who={notPaid} onClose={() => setNotPaid(null)} onDone={() => void qc.invalidateQueries({ queryKey: ["follow-ups"] })} />}
      {asking && <AskMoney s={asking} busy={cancel.isPending} onPick={(money) => cancel.mutate({ id: asking.id, money })} onClose={() => setAsking(null)} />}
    </>
  );
}

/** Obuna haqiqiy chek bilan ochilgan: pul qaytarilganmi, yo faqat obuna yopiladimi, ustoz aytadi */
function AskMoney(p: { s: AdminSubscription; busy: boolean; onPick: (money: boolean) => void; onClose: () => void }) {
  return (
    <Sheet open onClose={p.onClose} title={<SheetTitle sub={`${p.s.student.name}, ${p.s.planName}`}>Puli ham bekor qilinsinmi?</SheetTitle>}>
      <Button full variant="danger" disabled={p.busy} onClick={() => p.onPick(true)}>
        Ha, puli ham
      </Button>
      <Button full variant="sec" disabled={p.busy} onClick={() => p.onPick(false)}>
        Yoʻq, faqat obuna yopilsin
      </Button>
      <p className="text-center text-ds-sm text-ds-ink2">«Puli ham»: toʻlov «bekor qilingan» boʻladi va tushumdan chiqadi</p>
    </Sheet>
  );
}
