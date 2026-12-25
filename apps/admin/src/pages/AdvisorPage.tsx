import { ADVICE_AREA_LABELS, type Advice, type AdviceArea } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { AREA_ICON, AdviceItem, LEVEL, useAdvice, useReconcileAdvice } from "../components/Advisor";
import { LogoLoader } from "@onatili/ui/loader";
import { Note, Page, PageHead } from "@onatili/ui";
import { PANEL_PAGE } from "./more/MorePage";
import { api, errMsg } from "../lib/api";
import { fmtDateTime } from "../lib/format";
import { can } from "../lib/session";

/** Bo'limlar tartibi: kundalik ish (pul, esse, davomat) tepada, sekin o'zgaradiganlar pastda */
const AREAS: AdviceArea[] = ["payments", "essays", "attendance", "learning", "activity", "parents", "content"];

/**
 * Ustoz yordamchisi: bazadagi faktlardan chiqqan aniq ishlar.
 * Tepada — shoshilinchlari (bugun), keyin bo'limlar bo'yicha, oxirida joyida bo'lgan bo'limlar.
 */
export function AdvisorPage() {
  const q = useQuery({ queryKey: ["advisor"], queryFn: api.advisor });
  useReconcileAdvice(q.data?.advice, "platform");
  const adv = useAdvice(q.data?.advice ?? [], "platform");
  if (q.isPending) return <LogoLoader small className="py-24" />;
  if (q.isError)
    return (
      <Page className={PANEL_PAGE}>
        <PageHead title="Yordamchi" />
        <Note tone="bad">{errMsg(q.error)}</Note>
      </Page>
    );
  const d = q.data;
  const isTeacher = can("PAYMENTS");
  const areas = AREAS.filter((a) => isTeacher || a !== "payments");
  const urgent = adv.shown.filter((a) => a.level === "urgent");
  const rest = adv.shown.filter((a) => a.level !== "urgent");
  const byArea = (area: AdviceArea) => rest.filter((a) => a.area === area);
  const busy = areas.filter((a) => byArea(a).length);
  const calm = areas.filter((a) => !adv.shown.some((x) => x.area === a));
  const important = rest.filter((a) => a.level === "important").length;

  return (
    <Page className={`${PANEL_PAGE} space-y-6`}>
      <PageHead
        title="Yordamchi"
        sub={
          adv.shown.length === 0
            ? "Hamma narsa joyida: hozir qiladigan ish yoʻq."
            : `${urgent.length ? `${urgent.length} ta shoshilinch` : "Shoshilinch ish yoʻq"}${important ? `, ${important} ta muhim` : ""} ish bor. ✕ bilan yashiring: son oshsa yoki 7 kunda hal boʻlmasa yana chiqadi.`
        }
      />

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {d.pulse.map((p) => (
          <div key={p.label} className="card p-3">
            <p className="truncate text-xs font-bold text-ink-3" title={p.label}>
              {p.label}
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums">{p.value}</p>
            {p.hint && <p className="text-[11px] text-ink-3">{p.hint}</p>}
          </div>
        ))}
      </div>

      {urgent.length > 0 && (
        <section>
          <SectionTitle dot={LEVEL.urgent.dot} title="Birinchi navbatda" n={urgent.length} />
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
            {urgent.map((a) => (
              <AdviceItem key={a.key} a={a} onHide={() => adv.hide(a)} />
            ))}
          </div>
        </section>
      )}

      {busy.length > 0 && (
        <section>
          <SectionTitle title="Boʻlimlar boʻyicha" n={rest.length} />
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            {busy.map((area) => (
              <AreaBlock key={area} area={area} items={byArea(area)} onHide={adv.hide} />
            ))}
          </div>
        </section>
      )}

      {calm.length > 0 && (
        <section>
          <SectionTitle title="Joyida" />
          <div className="flex flex-wrap gap-2">
            {calm.map((a) => {
              const Icon = AREA_ICON[a];
              return (
                <span
                  key={a}
                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-800"
                >
                  <CheckCircle2 size={15} />
                  <Icon size={14} className="opacity-70" /> {ADVICE_AREA_LABELS[a]}
                </span>
              );
            })}
          </div>
        </section>
      )}

      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-4">
        <span>Hisoblangan: {fmtDateTime(d.generatedAt)}. Har tavsiya bazadagi raqamlardan, taxmin emas.</span>
        {adv.gone.length > 0 && (
          <button className="tap font-semibold text-ink-3 hover:text-ink hover:underline" onClick={() => adv.restoreAll(adv.gone)}>
            Yashirilganlarni qaytarish ({adv.gone.length})
          </button>
        )}
      </p>
    </Page>
  );
}

function SectionTitle({ title, n, dot }: { title: string; n?: number; dot?: string }) {
  return (
    <h2 className="mb-2 flex items-center gap-2 text-[15px] font-bold text-ink">
      {dot && <span className={`h-2 w-2 rounded-full ${dot}`} />}
      {title}
      {n !== undefined && <span className="rounded-full bg-surface-3 px-2 py-0.5 text-xs text-ink-3">{n}</span>}
    </h2>
  );
}

/** Bitta bo'lim (To'lovlar, Esselar...): sarlavha va shu bo'limdagi muhim/g'oya tavsiyalari */
function AreaBlock({ area, items, onHide }: { area: AdviceArea; items: Advice[]; onHide: (a: Advice) => void }) {
  const Icon = AREA_ICON[area];
  return (
    <div>
      <p className="mb-2 flex items-center gap-2 font-bold">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-soft text-brand">
          <Icon size={16} />
        </span>
        {ADVICE_AREA_LABELS[area]}
        <span className="text-sm font-semibold text-ink-4">{items.length}</span>
      </p>
      <div className="space-y-2">
        {items.map((a) => (
          <AdviceItem key={a.key} a={a} onHide={() => onHide(a)} showArea={false} />
        ))}
      </div>
    </div>
  );
}
