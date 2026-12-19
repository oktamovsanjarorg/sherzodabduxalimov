import { ESSAY_RUBRIC, ESSAY_SPECIAL, RUBRIC_STEPS, type EssaySpecialKey } from "@onatili/shared";
import { cx, Kbd } from "@onatili/ui";
import { effectiveScores, effectiveSpecial, type GradeAi, type GradeDraft } from "./item";

const fmt = (n: number) => String(n).replace(".", ",");
const SPECIALS = Object.keys(ESSAY_SPECIAL) as EssaySpecialKey[];

/** 0 1 2 — joriy bandga ball; Shift bilan yarimlik (Shift+0 = 0,5; Shift+1 = 1,5). Boshqa tugma: null */
export function digitScore(e: Pick<KeyboardEvent, "code" | "shiftKey">): number | null {
  const m = /^(?:Digit|Numpad)([0-2])$/.exec(e.code);
  if (!m) return null;
  const n = Number(m[1]);
  return e.shiftKey && n < 2 ? n + 0.5 : n;
}

const STEP = "grid min-h-[44px] min-w-0 flex-1 place-items-center rounded-ds-ctl text-[15px] font-semibold lg:min-h-[40px]";

/**
 * 12 band. Ustoz bosgani toʻla rang (siyoh); AI taklifi uzuq ramka (qalam): ustoz bosmaguncha baho emas.
 * Har qator klaviaturadan tanlanadi: Tab keyingi band, 0 1 2 ball.
 */
export function BandPicker({ draft, ai, onChange }: { draft: GradeDraft; ai: GradeAi | null; onChange: (d: GradeDraft) => void }) {
  const scores = effectiveScores(draft, ai);
  const special = effectiveSpecial(draft, ai);
  const set = (key: string, score: number) => onChange({ ...draft, scores: { ...draft.scores, [key]: score } });
  let last = "";
  return (
    <div className="flex flex-col gap-3">
      <SpecialPicker draft={draft} ai={ai} onChange={onChange} />
      {ai && !special && (
        <p className="text-ds-sm text-ds-ink2">Uzuq ramka: AI taklifi. Rozi boʻlmagan bandni bosib oʻzgartiring, rozi boʻlsangiz ham bosing.</p>
      )}
      {!special &&
        ESSAY_RUBRIC.map((c, i) => {
          const head = c.group !== last ? c.group : null;
          last = c.group;
          const mine = draft.scores[c.key];
          const suggested = ai?.scores[c.key];
          const shown = scores[c.key];
          const level = shown === undefined ? null : c.levels[RUBRIC_STEPS.indexOf(shown as (typeof RUBRIC_STEPS)[number])];
          return (
            <div key={c.key}>
              {head && <p className="mb-1.5 mt-2 text-ds-xs font-semibold uppercase tracking-wide text-ds-ink2">{head}</p>}
              <div
                role="group"
                aria-label={`${i + 1}. ${c.label}`}
                tabIndex={0}
                data-band={c.key}
                onKeyDown={(e) => {
                  const v = digitScore(e.nativeEvent);
                  if (v === null || e.ctrlKey || e.metaKey || e.altKey) return;
                  e.preventDefault();
                  set(c.key, v);
                  (e.currentTarget.parentElement?.nextElementSibling?.querySelector("[data-band]") as HTMLElement | null)?.focus();
                }}
                className={cx(
                  "rounded-ds-card bg-ds-paper p-3 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-ds-brand-ink",
                  shown === undefined && "ring-1 ring-ds-gold-ink/40",
                )}
              >
                <p className="mb-2 flex items-baseline gap-2 text-[15px] font-semibold">
                  <span className="text-ds-ink2">{i + 1}.</span>
                  <span className="min-w-0 flex-1">{c.label}</span>
                  {suggested !== undefined && mine === undefined && <span className="text-ds-xs font-semibold text-ds-pencil">AI: {fmt(suggested)}</span>}
                </p>
                <div className="flex gap-1.5">
                  {RUBRIC_STEPS.map((step) => {
                    const on = mine === step;
                    const aiPick = !on && mine === undefined && suggested === step;
                    return (
                      <button
                        key={step}
                        type="button"
                        tabIndex={-1}
                        aria-pressed={on}
                        data-ai={aiPick ? "" : undefined}
                        onClick={() => set(c.key, step)}
                        className={cx(
                          STEP,
                          on
                            ? "bg-ds-siyoh text-white"
                            : aiPick
                              ? "border-[1.5px] border-dashed border-ds-pencil bg-transparent text-ds-pencil"
                              : "bg-ds-well text-ds-ink",
                        )}
                      >
                        {fmt(step)}
                      </button>
                    );
                  })}
                </div>
                {level && <p className="mt-1.5 text-ds-sm text-ds-ink2">{level}</p>}
              </div>
            </div>
          );
        })}
      <p className="hidden items-center gap-1.5 text-ds-sm text-ds-ink2 lg:flex">
        <Kbd>Tab</Kbd> keyingi band <Kbd>0</Kbd>
        <Kbd>1</Kbd>
        <Kbd>2</Kbd> ball <Kbd>Shift</Kbd> yarimlik <Kbd>Ctrl</Kbd>
        <Kbd>Enter</Kbd> saqlash
      </p>
    </div>
  );
}

/** «Esse tekshirilmaydi» holatlari: tanlansa 12 band yashiriladi (mezonning 31–32-bandlari) */
export function SpecialPicker({ draft, ai, onChange }: { draft: GradeDraft; ai: GradeAi | null; onChange: (d: GradeDraft) => void }) {
  const special = effectiveSpecial(draft, ai);
  const proposed = draft.special === undefined ? ai?.special : null;
  return (
    <details className="rounded-ds-card bg-ds-paper p-3" open={!!special}>
      <summary className="min-h-[28px] cursor-pointer text-[15px] font-semibold">
        Esse tekshirilmaydigan holat{special ? `: ${ESSAY_SPECIAL[special].label}` : ""}
      </summary>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {SPECIALS.map((k) => {
          const on = draft.special === k;
          const aiPick = proposed === k;
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              onClick={() => onChange({ ...draft, special: on ? null : k })}
              className={cx(
                "min-h-[40px] rounded-full px-3.5 text-[14px] font-semibold",
                on ? "bg-ds-pen-fill text-white" : aiPick ? "border-[1.5px] border-dashed border-ds-pencil text-ds-pencil" : "bg-ds-well text-ds-ink",
              )}
            >
              {ESSAY_SPECIAL[k].label}, {ESSAY_SPECIAL[k].score} ball
            </button>
          );
        })}
      </div>
    </details>
  );
}
