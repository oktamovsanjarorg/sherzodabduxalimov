import { formatMoney, formatSum, type BillingCard, type BillingView, type PlanView } from "@onatili/shared";
import { Button, Card, CardHead, cx, EmptyState, Input, Note } from "@onatili/ui";
import { compressImage } from "@onatili/ui/image";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PageFoot } from "../../components/InnerPage";
import { api } from "../../lib/api";
import { haptic, hapticResult } from "../../lib/telegram";
import { sendError, TransferCard } from "./PayParts";
import { ReceiptButton } from "./ReceiptButton";

function Plans({ title, plans, value, onChange }: { title: string; plans: PlanView[]; value: string; onChange: (id: string) => void }) {
  return (
    <Card>
      <CardHead title={title} />
      <div role="radiogroup" aria-label="Tarif" className="flex flex-col gap-2">
        {plans.map((p) => {
          const on = p.id === value;
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                haptic();
                onChange(p.id);
              }}
              className={cx(
                "flex min-h-ds-row w-full items-center gap-3 rounded-ds-ctl border-[1.5px] px-3.5 py-2.5 text-left",
                on ? "border-ds-brand-ink" : "border-ds-line",
              )}
            >
              {plans.length > 1 && (
                <span
                  className={cx(
                    "grid size-[22px] flex-none place-items-center rounded-full border-2",
                    on ? "border-ds-brand bg-ds-brand text-white" : "border-ds-faint",
                  )}
                >
                  {on && <Check size={13} strokeWidth={3} aria-hidden="true" />}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block font-[550] leading-[1.3]">{p.name}</span>
                <span className="block text-ds-sm text-ds-ink2">{p.description ?? `${p.durationDays} kun`}</span>
              </span>
              <span className="flex-none whitespace-nowrap font-[650]">{formatSum(p.priceUzs)} soʻm</span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}

/** Tanlangan rasm yuborishdan oldin koʻrsatiladi */
function Preview({ url, onPick }: { url: string; onPick: (f: File) => void }) {
  const box = useRef<HTMLDivElement>(null);
  return (
    <Card data-testid="pay-preview">
      <div ref={box} className="scroll-mb-28 scroll-mt-28">
        <CardHead title="Chek rasmi" />
        <img
          src={url}
          alt="Chek"
          className="mx-auto max-h-72 rounded-lg object-contain"
          onLoad={() => {
            box.current?.scrollIntoView({ block: "center", behavior: "smooth" });
          }}
        />
        <p className="mb-3 mt-2 text-ds-sm text-ds-ink2">Ustoz chekni tekshirgach obuna ochiladi va botda xabar keladi.</p>
        <ReceiptButton quiet onPick={onPick} />
      </div>
    </Card>
  );
}

function PlanForm({ b, card }: { b: BillingView; card: BillingCard }) {
  const qc = useQueryClient();
  const [planId, setPlanId] = useState(b.plans[0]?.id ?? "");
  const [file, setFile] = useState<{ blob: Blob; url: string } | null>(null);
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const plan = b.plans.find((p) => p.id === planId);
  useEffect(() => () => (file ? URL.revokeObjectURL(file.url) : undefined), [file]);

  const send = useMutation({
    mutationFn: (blob: Blob) => api.submitPayment({ planId }, blob, note.trim()),
    onSuccess: () => {
      hapticResult("success");
      setFile(null);
      void qc.invalidateQueries({ queryKey: ["billing"] });
    },
    onError: (e) => setErr(sendError(e)),
  });
  const pick = async (f: File) => {
    setErr(null);
    try {
      const blob = await compressImage(f);
      setFile({ blob, url: URL.createObjectURL(blob) });
    } catch (e) {
      setErr(sendError(e));
    }
  };

  return (
    <>
      <Plans
        title={b.subscription ? "Obunani uzaytirish" : b.plans.length > 1 ? "Tarifni tanlang" : "Tarif"}
        plans={b.plans}
        value={planId}
        onChange={setPlanId}
      />
      <TransferCard title={plan ? `Kartaga ${formatMoney(plan.priceUzs)} oʻtkazing` : "Kartaga oʻtkazing"} card={card} />
      {file && <Preview url={file.url} onPick={(f) => void pick(f)} />}
      <Card>
        <CardHead title="Izoh" right={<span className="text-ds-sm text-ds-ink2">shart emas</span>} />
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={300}
          aria-label="Izoh"
          placeholder="Kimning kartasidan toʻlandi"
          // Klaviatura ochilib boʻlgach maydon koʻrinadigan joyga suriladi: pastdagi tugma ostida qolmasin (iPhone)
          onFocus={(e) => {
            const el = e.currentTarget;
            setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 300);
          }}
          className="scroll-mb-28"
        />
      </Card>
      <PageFoot>
        {err && <Note tone="bad">{err}</Note>}
        {file ? (
          <Button full disabled={!plan || send.isPending} onClick={() => send.mutate(file.blob)}>
            {send.isPending && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
            Chekni yuborish
          </Button>
        ) : (
          <ReceiptButton onPick={(f) => void pick(f)} />
        )}
      </PageFoot>
    </>
  );
}

/** Guruhsiz (online) oʻquvchi (10-rasm): tarif, karta, izoh; pastda chek rasmini tanlash, koʻrib yuborish */
export function PlanPay({ b }: { b: BillingView }) {
  if (!b.plans.length || !b.card)
    return (
      <Card>
        <EmptyState title="Toʻlov hali sozlanmagan" text="Obuna uchun ustozning yordamchisiga murojaat qiling." />
      </Card>
    );
  return <PlanForm b={b} card={b.card} />;
}
