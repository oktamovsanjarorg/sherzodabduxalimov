import {
  ESSAY_PROMPT_MAX,
  MAX_ESSAY_PAGES,
  formatDay,
  formatMoney,
  tashkentToday,
  type EssayConfig,
  type EssayModeName,
  type EssayTopic,
} from "@onatili/shared";
import { Bands, Card, Field, List, Note, Row, Textarea, cx } from "@onatili/ui";
import { PhotoPicker, type PickedPhoto } from "../../components/PhotoPicker";
import { MIN_WORDS, modeOptions } from "./useNewEssay";
import { emptyBands } from "./trend";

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

function ModeCard(p: { on: boolean; off: string | null; title: string; price: string; text: string; bands?: boolean; onPick: () => void }) {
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
      {p.bands && <Bands bands={emptyBands()} ai size="mini" className="mb-1" />}
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-ds-h2 font-[650]">{p.title}</span>
        <span className={cx("font-[650]", p.title === "AI" && "text-ds-brand-ink")}>{p.price}</span>
      </span>
      <span className="text-ds-sm text-ds-ink2">{p.off ?? p.text}</span>
    </button>
  );
}

/** 3-qadam: kim tekshiradi. AI taxmin beradi (qalamda), ustoz baho qoʻyadi (siyohda) */
export function ModeStep({ cfg, typed, mode, onPick }: { cfg: EssayConfig; typed: boolean; mode: EssayModeName | null; onPick: (m: EssayModeName) => void }) {
  const o = modeOptions(cfg, typed);
  const price = cfg.teacherPriceUzs ? formatMoney(cfg.teacherPriceUzs) : cfg.staffPreview ? "Sinov (toʻlovsiz)" : "Tez orada";
  return (
    <>
      <div role="radiogroup" aria-label="Kim tekshirsin" className="flex flex-col gap-2.5">
        <ModeCard
          on={mode === "AI"}
          off={o.aiOff}
          title="AI"
          price="Bepul"
          bands
          text={`1 daqiqada taxminiy ball, xatolar va maslahat. Bugun yana ${o.left} ta.`}
          onPick={() => onPick("AI")}
        />
        <ModeCard
          on={mode === "TEACHER"}
          off={o.teacherOff}
          title="Ustoz"
          price={price}
          text="Aniq baho, varaqda belgilar va ovozli izoh. 1–2 kun."
          onPick={() => onPick("TEACHER")}
        />
      </div>
      {o.aiOff && o.teacherOff && (
        <Note tone="warn">Hozir esseni shu yerdan yuborib boʻlmaydi. Esseni ustozga darsda topshiring: yoqilgach shu yerda yuborish mumkin boʻladi.</Note>
      )}
      <p className="px-1 text-ds-sm text-ds-ink2">Guruhda yozilgan esseni ustoz darsda oʻzi baholaydi: uni bu yerdan yuborish shart emas.</p>
    </>
  );
}
