import {
  ESSAY_PROMPT_MAX,
  MAX_ESSAY_PAGES,
  formatDay,
  formatMoney,
  tashkentToday,
  type EssayConfig,
  type EssayModeName,
  type EssayModeOptions,
  type EssayTopic,
} from "@onatili/shared";
import { Card, Field, List, Note, Row, Textarea, cx } from "@onatili/ui";
import type { ReactNode } from "react";
import { PhotoPicker, type PickedPhoto } from "../../components/PhotoPicker";
import { MIN_WORDS } from "./useNewEssay";

/** 1-qadam: mavzu. Ustoz bergan mavzu bir bosishda tanlanadi */
export function TopicStep({ prompt, onChange, topics }: { prompt: string; onChange: (v: string) => void; topics: EssayTopic[] }) {
  const open = topics.filter((t) => !t.written).slice(0, 5);
  return (
    <>
      <Field
        label="Esse mavzusi"
        hint={prompt.length > ESSAY_PROMPT_MAX - 150 ? `${prompt.length} / ${ESSAY_PROMPT_MAX} belgi` : "Topshiriq iqtibos bilan boʻlsa, toʻliq koʻchiring"}
      >
        <Textarea value={prompt} rows={3} maxLength={ESSAY_PROMPT_MAX} onChange={(e) => onChange(e.target.value)} placeholder="Masalan: Kitob — bilim manbai" />
      </Field>
      {open.length > 0 && (
        <Card flush data-testid="essay-topics">
          <h2 className="px-4 pt-4 text-ds-h2 font-[650]">Ustoz bergan mavzular</h2>
          <List className="pt-1">
            {open.map((t) => (
              <Row
                key={t.prompt}
                title={<span className="line-clamp-2">{t.prompt}</span>}
                sub={`Guruh essesi, ${formatDay(tashkentToday(Date.parse(t.date)))}`}
                chevron
                onClick={() => onChange(t.prompt)}
              />
            ))}
          </List>
        </Card>
      )}
    </>
  );
}

/** 2-qadam: varaqlar (rasm) yoki yozilgan matn */
export function SheetsStep(p: {
  typed: boolean;
  text: string;
  onText: (v: string) => void;
  words: number;
  photos: PickedPhoto[];
  busy: boolean;
  openCamera: boolean;
  onAdd: (files: File[]) => void;
  onRemove: (i: number) => void;
  err: string | null;
}) {
  if (p.typed) {
    return (
      <Field
        label="Esse matni"
        hint={`${p.words} ta soʻz${p.words < MIN_WORDS ? ` (kamida ${MIN_WORDS})` : p.words < 100 ? " · 100 tadan kam boʻlsa mezon boʻyicha 2 ball" : ""}`}
      >
        <Textarea value={p.text} rows={12} onChange={(e) => p.onText(e.target.value)} placeholder="Esse matnini shu yerga yozing" className="min-h-[45vh]" />
      </Field>
    );
  }
  return (
    <>
      <PhotoPicker
        items={p.photos.map((x) => ({ key: x.url, url: x.url }))}
        max={MAX_ESSAY_PAGES}
        busy={p.busy}
        autoOpenCamera={p.openCamera}
        onAdd={p.onAdd}
        onRemove={p.onRemove}
      />
      {p.photos.length > 0 && !p.err && <Note tone="ok">Rasmlar tiniq boʻlsa, yuborishga tayyor.</Note>}
    </>
  );
}

function ModeCard(p: { on: boolean; off: string | null; title: string; price: string; free?: boolean; onPick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={p.on}
      disabled={!!p.off}
      onClick={p.onPick}
      className={cx(
        "flex min-h-ds-tap w-full flex-col gap-1.5 rounded-ds-card border-2 bg-ds-paper p-4 text-left disabled:opacity-60",
        p.on ? "border-ds-brand" : "border-transparent",
      )}
    >
      <span className="flex w-full items-baseline justify-between gap-2">
        <span className="text-ds-h2 font-[650]">{p.title}</span>
        <span className={cx("shrink-0 font-[650]", p.free && "text-ds-brand-ink")}>{p.price}</span>
      </span>
      <span className="flex flex-col gap-0.5 text-ds-sm text-ds-ink2">{p.off ?? p.children}</span>
    </button>
  );
}

const TEACHER_GIVES = ["Aniq baho", "Xatolaringiz varaqda belgilanadi", "Ovozli izoh"];

/** 3-qadam: kim tekshiradi. Ustoz (pullik) birinchi; u hali yoqilmagan boʻlsa AI birinchi */
export function ModeStep(p: { cfg: EssayConfig; opt: EssayModeOptions; mode: EssayModeName | null; onPick: (m: EssayModeName) => void }) {
  const { cfg, opt } = p;
  const price = cfg.teacherPriceUzs ? formatMoney(cfg.teacherPriceUzs) : cfg.staffPreview ? "Sinov (toʻlovsiz)" : "Tez orada";
  const teacher = (
    <ModeCard key="t" on={p.mode === "TEACHER"} off={opt.teacherOff} title="Ustoz tekshiradi" price={price} onPick={() => p.onPick("TEACHER")}>
      {TEACHER_GIVES.map((t) => (
        <span key={t} className="font-semibold text-ds-ink">
          {t}
        </span>
      ))}
      <span>1–2 kunda tayyor</span>
      {opt.teacherNeedsPhoto && <span className="mt-1 font-semibold text-ds-brand-ink">Qoʻlyozma varaq rasmi kerak</span>}
    </ModeCard>
  );
  const ai = (
    <ModeCard key="a" on={p.mode === "AI"} off={opt.aiOff} title="AI tekshiradi" price="Bepul" free onPick={() => p.onPick("AI")}>
      <span>
        Taxminiy ball, 1 daqiqada. <span className="whitespace-nowrap">Bugun yana {opt.left} ta.</span>
      </span>
    </ModeCard>
  );
  return (
    <>
      <div role="radiogroup" aria-label="Kim tekshirsin" className="flex flex-col gap-2.5">
        {opt.teacherOff ? [ai, teacher] : [teacher, ai]}
      </div>
      {opt.aiOff && opt.teacherOff && (
        <Note tone="warn">Hozir esseni shu yerdan yuborib boʻlmaydi. Esseni ustozga darsda topshiring: yoqilgach shu yerda yuborish mumkin boʻladi.</Note>
      )}
    </>
  );
}
