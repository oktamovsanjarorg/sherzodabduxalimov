import { formatCard, formatMoney, type EssayConfig, type MyEssayDetail } from "@onatili/shared";
import { Button, Card, CardHead, Note } from "@onatili/ui";
import { compressImage } from "@onatili/ui/image";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, Copy, Loader2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PageFoot } from "../../components/InnerPage";
import { copyText } from "../../components/CopyLine";
import { api, ApiError } from "../../lib/api";
import { hapticResult } from "../../lib/telegram";

const errText = (e: unknown) => (e instanceof ApiError ? e.message : "Yuborib boʻlmadi. Internetni tekshirib, qayta urinib koʻring.");

function CardNumber({ card }: { card: NonNullable<EssayConfig["card"]> }) {
  const [done, setDone] = useState(false);
  return (
    <Card>
      <p className="text-ds-sm text-ds-ink2">Karta raqami</p>
      <div className="mt-1 flex items-center justify-between gap-3">
        <span className="whitespace-nowrap font-ds-serif text-[19px] font-semibold tabular-nums min-[420px]:text-[22px]">{formatCard(card.number)}</span>
        <Button
          size="sm"
          variant="sec"
          aria-label={done ? "Nusxalandi" : "Karta raqamini nusxalash"}
          onClick={async () => {
            await copyText(card.number);
            setDone(true);
            setTimeout(() => setDone(false), 1500);
          }}
        >
          {done ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          {done ? "Nusxalandi" : "Nusxalash"}
        </Button>
      </div>
      <p className="mt-1.5 text-ds-sm font-semibold">{card.holder}</p>
      {card.note && <p className="mt-1 text-ds-sm text-ds-ink2">{card.note}</p>}
    </Card>
  );
}

/** Chek rasmi: tanlash, ko'rish, qayta tanlash. Yuborish tugmasi pastda (PageFoot) */
function PayBox({ e, card, onDone }: { e: MyEssayDetail; card: NonNullable<EssayConfig["card"]>; onDone: () => void }) {
  const [file, setFile] = useState<{ blob: Blob; url: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => () => (file ? URL.revokeObjectURL(file.url) : undefined), [file]);
  const send = useMutation({
    mutationFn: (blob: Blob) => api.submitPayment({ essayId: e.id }, blob, ""),
    onSuccess: () => {
      hapticResult("success");
      onDone();
    },
    onError: (x) => setErr(errText(x)),
  });
  const pick = async (f?: File) => {
    if (!f) return;
    setErr(null);
    try {
      const blob = await compressImage(f);
      setFile({ blob, url: URL.createObjectURL(blob) });
    } catch (y) {
      setErr((y as Error).message);
    }
  };
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <CardNumber card={card} />
      <Card>
        <CardHead title="Chek rasmi" />
        {/* label + sr-only input: Telegram webview'larida dasturiy .click() fayl oynasini ochmasligi mumkin */}
        <label className="grid min-h-[140px] cursor-pointer place-items-center rounded-ds-ctl border-[1.5px] border-dashed border-ds-brand bg-ds-soft p-3 text-center text-ds-sm font-semibold text-ds-brand-ink">
          {file ? (
            <span className="flex flex-col items-center gap-2">
              <img src={file.url} alt="Chek" className="max-h-56 rounded-lg object-contain" />
              Boshqa rasm tanlash
            </span>
          ) : (
            <span className="flex flex-col items-center gap-1.5">
              <Upload size={24} aria-hidden="true" /> Toʻlov chekini yuklang
            </span>
          )}
          <input
            ref={input}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(x) => {
              const f = x.target.files?.[0];
              x.target.value = "";
              void pick(f);
            }}
          />
        </label>
        <p className="mt-2 text-ds-sm text-ds-ink2">Ustoz toʻlovni tasdiqlagach esse navbatga tushadi, botda xabar keladi.</p>
      </Card>
      {err && <Note tone="bad">{err}</Note>}
      <PageFoot>
        <Button full disabled={!file || send.isPending} onClick={() => file && send.mutate(file.blob)}>
          {send.isPending && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
          Chekni yuborish
        </Button>
      </PageFoot>
    </>
  );
}

/** Ustoz tekshiruvi: to'lov (maket ilova-05, 3-holat). Chek yuborilgach tasdiqlanishini kutadi */
export function EssayPay({ e, onChange }: { e: MyEssayDetail; onChange: () => void }) {
  const cfg = useQuery({ queryKey: ["essay-config"], queryFn: api.essayConfig });
  const p = e.payment;
  if (p?.status === "PENDING")
    return (
      <Card role="status" className="flex flex-col gap-2 text-center" data-testid="essay-waiting">
        <h2 className="text-ds-h2 font-[650]">Chekingiz tekshirilmoqda</h2>
        <p className="text-ds-sm text-ds-ink2">Tasdiqlangach esse ustozga yuboriladi, botda xabar keladi.</p>
      </Card>
    );
  const card = cfg.data?.card;
  return (
    <>
      {p?.status === "REJECTED" && <Note tone="bad">Chek qabul qilinmadi{p.reviewNote ? `: ${p.reviewNote}` : ""}. Tiniq rasm bilan qayta yuboring.</Note>}
      <p className="px-1 text-ds-sm text-ds-ink2">Kartaga {formatMoney(e.priceUzs ?? 0)} oʻtkazing, keyin chek rasmini yuklang.</p>
      {cfg.data && !card && <Note tone="warn">Toʻlov hali sozlanmagan. Ustozga yozing yoki keyinroq urinib koʻring.</Note>}
      {card && <PayBox e={e} card={card} onDone={onChange} />}
    </>
  );
}
