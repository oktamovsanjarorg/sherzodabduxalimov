import { formatScore } from "@onatili/shared";
import { Blocker, Button, cx, Kbd, Note, Page, Pane, Segment, Skeleton, Tag } from "@onatili/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Lock } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { errMsg } from "../../lib/api";
import { GRADE_KINDS, GRADING_KEYS, type GradeKind } from "../../lib/grading-api";
import { R } from "../../lib/routes";
import { useToast } from "../../lib/toast";
import { GradeForm, totalOf } from "./GradeForm";
import { Sheets } from "./Sheets";
import { TextPane } from "./TextPane";
import type { GradeItem } from "./item";
import { useClaim } from "./use-claim";
import { useDraft } from "./use-draft";
import { useGradeItem } from "./use-item";
import { useQueueNav } from "./use-queue-nav";

type Tab = "sheet" | "band" | "text";
/** Pastda: telefonda menyu va uning ustidagi «Saqlash» paneli, kompyuterda faqat panel */
const PAGE = "mx-auto w-full max-w-[1400px] pb-[calc(var(--tabbar-h)+100px)] md:gap-4 md:px-[30px] md:pb-24 md:pt-[22px]";

/** Bitta ish: /baholash/ish/:kind/:id. Tur noma'lum bo'lsa navbatga qaytadi */
export function GradeScreen() {
  const { kind = "", id = "" } = useParams();
  const navigate = useNavigate();
  const ok = (GRADE_KINDS as readonly string[]).includes(kind);
  const state = useGradeItem(ok ? (kind as GradeKind) : "essay", ok ? id : "");
  useEffect(() => {
    if (!ok) navigate(R.grading, { replace: true });
  }, [ok, navigate]);
  if (!ok) return null;
  if (state.item) return <Grader key={`${kind}:${id}`} item={state.item} />;
  return (
    <Page className={PAGE}>
      <BackHead title="Baholash" />
      {state.pending ? (
        <div className="flex flex-col gap-3" aria-busy="true">
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="h-72 w-full rounded-ds-card" />
        </div>
      ) : (
        <Blocker
          bad
          icon={<Lock size={28} aria-hidden="true" />}
          title="Ish topilmadi"
          text={state.error ? errMsg(state.error) : "Bu ish oʻchirilgan yoki allaqachon baholangan."}
          action={<Button onClick={() => navigate(R.grading)}>Navbatga qaytish</Button>}
        />
      )}
    </Page>
  );
}

function BackHead({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  const navigate = useNavigate();
  return (
    <header className="flex items-center gap-2 pt-1">
      <button
        type="button"
        aria-label="Navbatga qaytish"
        onClick={() => navigate(R.grading)}
        className="grid size-11 flex-none place-items-center rounded-ds-ctl text-ds-brand-ink"
      >
        <ArrowLeft size={22} aria-hidden="true" />
      </button>
      <div className="min-w-0 flex-1">
        <h1 className="truncate font-ds-serif text-ds-h1 font-semibold lg:text-ds-h1-lg">{title}</h1>
        {sub && <p className="truncate text-ds-sm text-ds-ink2">{sub}</p>}
      </div>
      {right}
    </header>
  );
}

function Grader({ item }: { item: GradeItem }) {
  const navigate = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const skip = (params.get("skip") ?? "").split(",").filter(Boolean);
  const claim = useClaim(item.kind, item.id);
  const nav = useQueueNav(item.kind, item.id);
  const { draft, setDraft, clear, restored } = useDraft(`${item.kind}:${item.id}`, item.initial);
  const [voice, setVoice] = useState<Blob | null>(null);
  const [tab, setTab] = useState<Tab>("band");
  const total = totalOf(item, draft);

  const go = async (skipped: string[]) => {
    const t = await nav.next(skipped);
    if (!t) {
      toast("Navbat tugadi");
      return navigate(R.grading);
    }
    navigate(`${R.grade(t.kind, t.id)}${skipped.length ? `?skip=${skipped.join(",")}` : ""}`, { replace: true });
  };
  const save = useMutation({
    mutationFn: () => item.save(draft, voice),
    onSuccess: async () => {
      clear();
      toast(`Saqlandi: ${formatScore(total ?? 0)}/${formatScore(item.max)}${voice ? " · ovozli izoh bilan" : ""}. Oʻquvchiga yuborildi`);
      await Promise.all(GRADING_KEYS.map((k) => qc.invalidateQueries({ queryKey: [k] })));
      await go(skip);
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const submit = () => total !== null && !save.isPending && save.mutate();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        submit();
      } else if (e.key === "Escape" && !document.querySelector("[data-overlay], [role=dialog]") && !(e.target instanceof HTMLTextAreaElement)) {
        navigate(R.grading);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  // Kompyuterda birinchi bandga fokus: darrov 0 1 2 bilan baholash mumkin
  useEffect(() => {
    if (item.mode === "rubric" && window.matchMedia("(min-width: 1024px)").matches) document.querySelector<HTMLElement>("[data-band]")?.focus();
  }, [item.mode]);

  const tabs = [
    { value: "sheet" as const, label: "Varaq" },
    { value: "band" as const, label: item.mode === "points" ? "Ball" : "Mezon" },
    ...(item.text ? [{ value: "text" as const, label: "Matn" }] : []),
  ];
  const pane = (t: Tab) => cx(tab === t ? "flex" : "hidden", "lg:flex");
  return (
    <Page className={PAGE}>
      <BackHead
        title={item.name}
        sub={item.sub}
        right={
          nav.position ? (
            <Tag tone="mute">
              {nav.position.n} / {nav.position.of}
            </Tag>
          ) : undefined
        }
      />
      <div className="flex flex-col gap-3">
        {claim.by && (
          <Note tone="warn" className="flex flex-wrap items-center gap-3">
            <span className="min-w-0 flex-1">
              <b>{claim.by}</b> bu ishni ochgan (10 daqiqa band). Ikkalangiz baholasangiz, oxirgi saqlagan baho qoladi.
            </span>
            <Button size="sm" variant="sec" onClick={() => void go([...skip, item.id])}>
              Keyingisiga oʻtish
            </Button>
            <Button size="sm" variant="sec" onClick={claim.takeOver}>
              Baribir ochish
            </Button>
          </Note>
        )}
        {restored && <Note tone="ok">Yarim qolgan bahoyingiz tiklandi.</Note>}
        {item.busy && <Note tone="ok">{item.busy}</Note>}
        {item.error && <Note tone="bad">AI tekshira olmadi: {item.error}. Varaqqa qarab oʻzingiz baholang.</Note>}
        <Segment className="lg:hidden" label="Boʻlim" options={tabs} value={tab} onChange={setTab} />
        <div className="grid gap-4 lg:h-[calc(100vh-210px)] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
          <div className="flex min-h-0 flex-col gap-4">
            <Pane title="Varaq" className={cx(pane("sheet"), "lg:min-h-0 lg:flex-[3]")} aria-label="Varaq">
              {item.prompt && (
                <p className="text-ds-sm text-ds-ink2">
                  Mavzu: <b className="text-ds-ink">{item.prompt}</b>
                </p>
              )}
              <Sheets item={item} />
            </Pane>
            {item.text && (
              <Pane title={item.transcriptBase ? "AI oʻqigan matn" : "Matn"} className={cx(pane("text"), "lg:max-h-[38%] lg:min-h-0 lg:flex-[2]")}>
                <TextPane item={item} draft={draft} onChange={setDraft} />
              </Pane>
            )}
          </div>
          <Pane title={item.mode === "points" ? "Ball" : "Mezon"} className={cx(pane("band"), "lg:min-h-0")} aria-label="Mezon">
            <GradeForm item={item} draft={draft} onChange={setDraft} voice={voice} onVoice={setVoice} />
          </Pane>
        </div>
      </div>
      {/* Telefonda pastki menyu ustida turadi: menyu hamma sahifada koʻrinadi. Klaviatura ochilib ekran pasaysa, panel sahifa oxiriga tushadi: izoh maydoni koʻrinib tursin */}
      <div className="fixed inset-x-3 bottom-[calc(var(--tabbar-h)+8px)] z-20 flex items-center gap-2 border-ds-line bg-ds-paper px-2.5 py-2.5 max-md:rounded-ds-card max-md:[box-shadow:var(--tabbar-shadow)] max-md:[@media(max-height:480px)]:static md:inset-x-0 md:bottom-0 md:left-[var(--sidebar-w)] md:border-t md:px-[30px] md:pb-[max(10px,var(--safe-bottom))]">
        <Button variant="sec" className="max-md:!px-2.5 max-md:text-[14px]" onClick={() => void go([...skip, item.id])}>
          Oʻtkazib yuborish
        </Button>
        <Button
          full
          className="min-w-0 leading-tight max-md:!whitespace-normal max-md:!px-2 max-md:text-[14px]"
          disabled={total === null || save.isPending}
          onClick={submit}
        >
          Saqlash va keyingisi{total !== null ? `, ${formatScore(total)} ball` : ""}
          <Kbd className="ml-1 border-white/40 bg-transparent text-white">Ctrl+Enter</Kbd>
        </Button>
      </div>
    </Page>
  );
}
