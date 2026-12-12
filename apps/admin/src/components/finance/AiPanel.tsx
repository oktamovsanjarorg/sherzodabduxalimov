import { AI_PROVIDERS, AI_PROVIDER_LABELS, type AiDay, type AiFinance, type AiProviderView } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { errMsg } from "../../lib/api";
import { financeApi, SERIES, usd } from "../../lib/finance-api";
import { Badge, Spinner } from "../ui";
import { AiSettings } from "./AiSettings";
import { BalanceInput } from "./BalanceInput";

const n = (x: number) => (x >= 1e6 ? `${(x / 1e6).toFixed(1)} mln` : x >= 1e3 ? `${Math.round(x / 1e3)} ming` : String(x));
const color = (p: string) => SERIES[AI_PROVIDERS.indexOf(p as (typeof AI_PROVIDERS)[number])];
/** Qoldiqni API orqali o'zi aytadigan provayderlar: qo'lda kiritilmaydi */
const SELF_REPORTED = new Set<string>(["deepseek"]);

function ProviderCard({ p }: { p: AiProviderView }) {
  const low = p.daysLeft !== null && p.daysLeft < 7;
  return (
    <div className="card p-4">
      <p className="flex items-center gap-2 text-sm font-bold">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color(p.provider) }} />
        {AI_PROVIDER_LABELS[p.provider]}
        {!p.configured && <Badge>ulanmagan</Badge>}
      </p>
      <p className="mt-2 text-xs text-ink-3">Qoldiq</p>
      <p className={`text-3xl font-bold tracking-tight ${low ? "text-red-700" : ""}`}>{usd(p.balance)}</p>
      <p className="text-xs text-ink-3">
        {p.balanceSource === "live"
          ? "Hisobdan, hozir"
          : p.balanceSource === "estimate"
            ? "Taxminiy: siz kiritgan qoldiq + to'ldirish − sarf"
            : SELF_REPORTED.has(p.provider)
              ? "Hisobdan olib bo'lmadi"
              : "OpenAI va Gemini qoldiqni dasturga aytmaydi"}
      </p>
      {!SELF_REPORTED.has(p.provider) && <BalanceInput provider={p.provider} empty={p.balance === null} />}
      {p.daysLeft !== null && (
        <p className={`mt-1 flex items-center gap-1 text-xs font-semibold ${low ? "text-red-700" : "text-ink-2"}`}>
          {low && <AlertTriangle size={13} />} Shu sur'atda ~{p.daysLeft} kunga yetadi
        </p>
      )}
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        {(
          [
            ["Bugun", p.today],
            ["7 kun", p.last7],
            ["30 kun", p.last30],
          ] as const
        ).map(([l, v]) => (
          <div key={l} className="rounded-lg bg-surface-2 px-1 py-1.5">
            <dd className="text-sm font-bold tabular-nums">{usd(v)}</dd>
            <dt className="text-[11px] text-ink-3">{l}</dt>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[11px] text-ink-4">
        {p.costSource === "real" ? "Sarf OpenAI hisobidan (haqiqiy)" : "Sarf tokenlardan (taxminiy)"} · 30 kunda {p.requests30} ta so'rov
        {p.real30 !== null && p.provider === "deepseek" ? ` · qoldiq bo'yicha haqiqiy sarf ${usd(p.real30)}` : ""}
      </p>
    </div>
  );
}

/** 30 kun: kunlik sarf, provayderlar ustma-ust (bitta o'q, dollar) */
function Daily({ days }: { days: AiDay[] }) {
  const total = (d: AiDay) => Object.values(d.usd).reduce((t, v) => t + (v ?? 0), 0);
  const max = Math.max(0.0001, ...days.map(total));
  return (
    <section className="card p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">Kunlik sarf (30 kun)</h2>
        <div className="flex flex-wrap gap-3 text-xs text-ink-2">
          {AI_PROVIDERS.map((p, i) => (
            <span key={p} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES[i] }} /> {AI_PROVIDER_LABELS[p]}
            </span>
          ))}
        </div>
      </div>
      <div className="flex h-36 items-end gap-[3px]">
        {days.map((d) => (
          <div
            key={d.day}
            title={`${d.day.slice(8)}.${d.day.slice(5, 7)}: ${usd(total(d))} · ${d.requests} ta so'rov\n${AI_PROVIDERS.filter((p) => d.usd[p])
              .map((p) => `${AI_PROVIDER_LABELS[p]}: ${usd(d.usd[p])}`)
              .join("\n")}`}
            className="flex h-full min-w-0 flex-1 flex-col-reverse gap-[2px] hover:opacity-80"
          >
            {AI_PROVIDERS.filter((p) => d.usd[p]).map((p) => (
              <div
                key={p}
                className="w-full first:rounded-b-none last:rounded-t"
                style={{ height: `${((d.usd[p] ?? 0) / max) * 100}%`, minHeight: 2, background: color(p) }}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-ink-4">
        <span>{`${days[0]?.day.slice(8)}.${days[0]?.day.slice(5, 7)}`}</span>
        <span>Bugun</span>
      </div>
    </section>
  );
}

function Models({ f }: { f: AiFinance }) {
  if (!f.models.length) return null;
  return (
    <section className="card overflow-x-auto p-4 sm:p-5">
      <h2 className="mb-3 font-bold">Modellar (30 kun)</h2>
      <table className="w-full min-w-[520px] text-sm">
        <thead className="text-left text-xs text-ink-3">
          <tr>
            <th className="py-1 font-semibold">Model</th>
            <th className="font-semibold">So'rov</th>
            <th className="font-semibold">Kirish / kesh / chiqish token</th>
            <th className="text-right font-semibold">Sarf</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {f.models.map((m) => (
            <tr key={`${m.provider}/${m.model}`}>
              <td className="py-2 font-semibold">{m.model}</td>
              <td className="tabular-nums">{m.requests}</td>
              <td className="tabular-nums text-ink-2">
                {n(m.inputTokens)} / {n(m.cachedTokens)} / {n(m.outputTokens)}
              </td>
              <td className="text-right font-bold tabular-nums">{m.usd === null ? <Badge tone="amber">narx yo'q</Badge> : usd(m.usd)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function AiPanel() {
  const q = useQuery({ queryKey: ["finance", "ai"], queryFn: financeApi.ai, refetchInterval: 60_000 });
  if (q.isPending) return <Spinner className="text-ink-4" />;
  if (q.isError) return <p className="text-sm text-red-600">{errMsg(q.error)}</p>;
  const f = q.data;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {/* Ulanmagan va oxirgi 30 kunda sarfi yo'q hisob (masalan, o'chirilgan OpenRouter, DeepSeek) ko'rsatilmaydi */}
        {f.providers
          .filter((p) => p.configured || p.last30)
          .map((p) => (
            <ProviderCard key={p.provider} p={p} />
          ))}
      </div>
      <Daily days={f.days} />
      <Models f={f} />
      <AiSettings f={f} />
      <p className="text-xs text-ink-4">
        Sarf har bir AI so'rovining tokenlaridan va pastdagi narxlardan hisoblanadi (taxminiy).
        {f.trackingSince ? ` Yozish ${new Date(f.trackingSince).toLocaleDateString("uz")} dan boshlangan.` : " Yozish shu yangilanishdan boshlanadi."} DeepSeek
        qoldig'i (ulangan bo'lsa) to'g'ridan-to'g'ri hisobdan olinadi; OpenAI va Gemini qoldiqni API orqali aytmaydi.
      </p>
    </div>
  );
}
