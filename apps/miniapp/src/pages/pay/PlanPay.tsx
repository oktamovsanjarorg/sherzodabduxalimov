import { formatSum, type BillingCard, type BillingView, type PlanView } from "@onatili/shared";
import { Button, Card, CardHead, cx, EmptyState, Input, Note } from "@onatili/ui";
import { compressImage } from "@onatili/ui/image";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { PageFoot } from "../../components/InnerPage";
import { api } from "../../lib/api";
import { haptic, hapticResult } from "../../lib/telegram";
import { sendError, TransferCard } from "./PayParts";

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
                "flex min-h-ds-row w-full items-center gap-3 rounded-ds-ctl border-[1.5px] px-3 py-2.5 text-left",
                on ? "border-ds-brand-ink bg-ds-soft" : "border-ds-line",
              )}
            >
              <span
                className={cx(
                  "grid size-[22px] flex-none place-items-center rounded-full border-2",
                  on ? "border-ds-brand bg-ds-brand text-white" : "border-ds-faint",
                )}
              >
                {on && <Check size={13} strokeWidth={3} aria-hidden="true" />}
              </span>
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

function ReceiptPicker({ url, onPick }: { url: string | null; onPick: (f: File | undefined) => void }) {
  return (
    // label + sr-only input: Telegram webviewʼlarida dasturiy .click() fayl oynasini ochmasligi mumkin
    <label className="relative grid min-h-[120px] cursor-pointer place-items-center rounded-ds-ctl border-[1.5px] border-dashed border-ds-brand-ink bg-ds-soft p-3 text-center text-ds-sm font-semibold text-ds-brand-ink focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ds-brand-ink">
      {url ? (
        <span className="flex flex-col items-center gap-2">
          <img src={url} alt="Chek" className="max-h-72 rounded-lg object-contain" />
          Boshqa rasm tanlash
        </span>
      ) : (
        <span className="flex flex-col items-center gap-1.5">
          <Upload size={24} aria-hidden="true" /> Toʻlov chekining rasmini tanlang
        </span>
      )}
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          onPick(f);
        }}
      />
    </label>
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
  const pick = async (f: File | undefined) => {
    setErr(null);
    if (!f) return;
    try {
      const blob = await compressImage(f);
      setFile({ blob, url: URL.createObjectURL(blob) });
    } catch (e) {
      setErr(sendError(e));
    }
  };

  return (
    <>
      <Plans title={b.subscription ? "1. Obunani uzaytirish" : "1. Tarifni tanlang"} plans={b.plans} value={planId} onChange={setPlanId} />
      <TransferCard title="2. Kartaga pul oʻtkazing" card={card}>
        {plan && (
          <p className="mt-2 text-ds-sm text-ds-ink2">
            Oʻtkaziladigan summa: <b className="text-ds-ink">{formatSum(plan.priceUzs)} soʻm</b>
          </p>
        )}
      </TransferCard>
      <Card>
        <CardHead title="3. Chek rasmini yuklang" />
        <ReceiptPicker url={file?.url ?? null} onPick={(f) => void pick(f)} />
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={300}
          aria-label="Izoh (ixtiyoriy)"
          placeholder="Izoh: kimning kartasidan"
          // Klaviatura ochilib boʻlgach maydon koʻrinadigan joyga suriladi: pastdagi tugma ostida qolmasin (iPhone)
          onFocus={(e) => {
            const el = e.currentTarget;
            setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 300);
          }}
          className="mt-3 scroll-mb-28"
        />
        <p className="mt-2 text-ds-sm text-ds-ink2">Ustoz chekni tekshirgach obuna ochiladi va botda xabar keladi.</p>
      </Card>
      <PageFoot>
        {err && <Note tone="bad">{err}</Note>}
        <Button full disabled={!file || !plan || send.isPending} onClick={() => file && send.mutate(file.blob)}>
          {send.isPending && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
          Chekni yuborish
        </Button>
      </PageFoot>
    </>
  );
}

/** Guruhsiz (online) oʻquvchi: tarif, karta, chek (3 qadam) */
export function PlanPay({ b }: { b: BillingView }) {
  if (!b.plans.length || !b.card)
    return (
      <Card>
        <EmptyState title="Toʻlov hali sozlanmagan" text="Obuna uchun ustozning yordamchisiga murojaat qiling." />
      </Card>
    );
  return <PlanForm b={b} card={b.card} />;
}
