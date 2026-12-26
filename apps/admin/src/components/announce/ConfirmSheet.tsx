import { quietUntil } from "@onatili/shared";
import { Button, Field, Input, Note } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { errMsg } from "../../lib/api";
import { announceApi, useAnnouncePhoto } from "../../lib/announce-api";
import { PanelSheet } from "../PanelUi";
import { dayTime } from "../tg/tg-ui";
import { NameList, nameLines } from "./NameList";
import { TelegramPreview } from "./TelegramPreview";
import type { Draft } from "./useDraft";
import type { Target } from "./useTarget";

/** datetime-local qiymati (mahalliy vaqt) */
const toLocal = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** Yuborishdan oldingi tasdiq: nechta kishiga, kimlarga, kimga yetmaydi va qachon */
export function ConfirmSheet({ draft, target, timed, onClose }: { draft: Draft; target: Target; timed: boolean; onClose: () => void }) {
  const { f, send } = draft;
  const planned = f.scheduledAt && Date.parse(f.scheduledAt) > Date.now() ? new Date(f.scheduledAt) : null;
  const [quiet] = useState(() => quietUntil());
  const [timing, setTiming] = useState(timed || !!planned);
  const [at, setAt] = useState(() => toLocal(planned ?? quiet ?? new Date(Date.now() + 3600_000)));
  // Tasdiqda har doim yangi hisob: tanlangandan beri odam qoʻshilgan boʻlishi mumkin
  const reach = useQuery({
    queryKey: ["announce-preview", target.audience, "confirm"],
    queryFn: () => announceApi.preview(target.audience),
    gcTime: 0,
    staleTime: 0,
  });
  const photo = useAnnouncePhoto(f.photoFileId ?? null);
  const p = reach.data;
  const date = new Date(at);
  const bad = Number.isNaN(date.getTime()) || date.getTime() < Date.now() + 60_000;
  const go = (when: Date | null) => send.mutate(when?.toISOString() ?? null, { onSuccess: onClose });
  const off = !p?.reachable || send.isPending;
  const n = p?.reachable ?? 0;

  return (
    <PanelSheet title={!p ? "Hisoblanmoqda…" : n ? `${n} kishiga yuborilsinmi?` : "Hech kimga bormaydi"} onClose={onClose}>
      <TelegramPreview text={f.text} photo={photo} buttonText={f.buttonText} buttonUrl={f.buttonUrl} name={p?.sample[0]?.split(" ")[0]} />
      {reach.isError && <Note tone="bad">{errMsg(reach.error)}</Note>}
      <p className="text-[15px]">
        <span className="text-ds-ink2">Kimga:</span> {target.who}
        {f.silent && <span className="text-ds-ink2"> · ovozsiz</span>}
      </p>
      {p && (
        <div className="border-t border-ds-line">
          <NameList title={`Kimlarga boradi · ${n}`} lines={nameLines(p.names)} total={n} />
          <NameList title={`Botga kirmagan, ularga bormaydi · ${p.noTelegram}`} lines={nameLines(p.missing)} total={p.noTelegram} />
        </div>
      )}
      {timing ? (
        <>
          <Field label="Qachon yuborilsin" error={bad ? "Kamida 1 daqiqa keyingi vaqtni tanlang" : undefined}>
            <Input type="datetime-local" value={at} min={toLocal(new Date())} onChange={(e) => setAt(e.target.value)} />
          </Field>
          <Button full disabled={off || bad} onClick={() => go(date)}>
            {bad ? "Vaqtni tanlang" : `${dayTime(date.toISOString())} da yuborish`}
          </Button>
          <Button full variant="sec" disabled={off} onClick={() => go(null)}>
            Hozir yuborish
          </Button>
        </>
      ) : quiet ? (
        <>
          <p className="rounded-ds-ctl bg-ds-gold-soft px-3.5 py-3 text-[14px] text-ds-gold-ink">
            Hozir kech boʻldi. Ertalab 08:00 da yuborsangiz, hech kim bezovta boʻlmaydi.
          </p>
          <Button full disabled={off} onClick={() => go(quiet)}>
            Ertalab 08:00 da yuborish
          </Button>
          <Button full variant="sec" disabled={off} onClick={() => go(null)}>
            Hozir yuborish
          </Button>
          <Button full variant="sec" disabled={off} onClick={() => setTiming(true)}>
            Boshqa vaqt
          </Button>
        </>
      ) : (
        <>
          <Button full disabled={off} onClick={() => go(null)}>
            {n ? `${n} kishiga yuborish` : "Yuborish"}
          </Button>
          <Button full variant="sec" disabled={off} onClick={() => setTiming(true)}>
            Vaqtini belgilash
          </Button>
        </>
      )}
      <p className="text-center text-[13px] text-ds-ink2">Yuborgandan keyin 48 soat ichida hammadan qaytarib olish mumkin.</p>
    </PanelSheet>
  );
}
