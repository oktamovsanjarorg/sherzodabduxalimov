import type { AnnounceRow } from "@onatili/shared";
import { Button, Field, Input } from "@onatili/ui";
import { BellOff, Bold, Clock, FileText, FlaskConical, ImagePlus, Link2, NotebookPen, Save, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { plainText } from "../../lib/format";
import { MenuRow, PanelSheet, Select } from "../PanelUi";
import { dayTime } from "../tg/tg-ui";
import { TEMPLATES } from "./templates";
import type { Draft } from "./useDraft";

export type ExtrasView = "menu" | "button" | "templates" | "drafts" | "discard";

/** O'quvchi ilovasidagi sahifalar: tugma bosilganda shu sahifa ochiladi */
const APP_PAGES: [string, string][] = [
  ["app:/", "Bosh sahifa"],
  ["app:/lessons", "Darslar"],
  ["app:/tests", "Testlar"],
  ["app:/mocks", "Sinov imtihonlari"],
  ["app:/essays", "Esselar"],
  ["app:/subscribe", "Toʻlov / obuna"],
  ["app:/my-attendance", "Davomat"],
  ["app:/stats", "Natijalar"],
];
const LINK = "link";

/** Yozish joyidagi biriktirish tugmasi: rasm, tugma, vaqt, qoralama va qolgan qoʻshimchalar */
export function ExtrasSheet({
  draft,
  drafts,
  view: first,
  onFormat,
  onTime,
  onOpenDraft,
  onClose,
}: {
  draft: Draft;
  drafts: readonly AnnounceRow[];
  view: ExtrasView;
  /** Matnni bezash qatorini koʻrsatish */
  onFormat: () => void;
  onTime: () => void;
  onOpenDraft: (id: string) => void;
  onClose: () => void;
}) {
  const [view, setView] = useState(first);
  const file = useRef<HTMLInputElement>(null);
  const { f, set, problem } = draft;
  if (view === "button") return <ButtonSheet draft={draft} onClose={onClose} />;
  if (view === "discard") return <DiscardSheet draft={draft} onBack={() => setView("menu")} onClose={onClose} />;
  if (view === "drafts") return <DraftsSheet drafts={drafts} onOpen={onOpenDraft} onClose={onClose} />;
  if (view === "templates")
    return (
      <PanelSheet title="Tayyor matnlar" onClose={onClose}>
        <ul>
          {TEMPLATES.map(([name, text]) => (
            <MenuRow key={name} Icon={FileText} title={name} sub={plainText(text)} onClick={() => (set({ text }), onClose())} />
          ))}
        </ul>
      </PanelSheet>
    );
  const close = (fn: () => void) => () => {
    fn();
    onClose();
  };
  return (
    <PanelSheet title="Eʼlonga qoʻshish" onClose={onClose}>
      <input
        ref={file}
        type="file"
        aria-label="Rasm tanlash"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) close(() => draft.upload.mutate(picked))();
        }}
      />
      <ul className="[&>li:first-child]:border-t-0">
        <MenuRow Icon={ImagePlus} title={f.photoFileId ? "Rasmni almashtirish" : "Rasm"} sub="Matn rasm ostida chiqadi" onClick={() => file.current?.click()} />
        <MenuRow
          Icon={Link2}
          title="Xabar ostida tugma"
          sub={f.buttonText ? `«${f.buttonText}»` : "Ilova sahifasi yoki havola ochadi"}
          onClick={() => setView("button")}
        />
        <MenuRow Icon={NotebookPen} title="Tayyor matnlar" sub="Dars bekor, vaqt oʻzgardi, tabrik" onClick={() => setView("templates")} />
        <MenuRow Icon={Bold} title="Matnni bezash" sub="Qalin, kursiv va oluvchining ismi" onClick={close(onFormat)} />
        <MenuRow
          Icon={BellOff}
          title={f.silent ? "Ovoz bilan yuborish" : "Ovozsiz yuborish"}
          sub={f.silent ? "Hozir ovozsiz tanlangan" : "Telefonda tovush chiqmaydi"}
          onClick={close(() => set({ silent: !f.silent }))}
        />
        <MenuRow Icon={Clock} title="Vaqtini belgilash" sub={problem ?? "Oʻzi belgilangan vaqtda ketadi"} disabled={!!problem} onClick={onTime} />
        <MenuRow
          Icon={FlaskConical}
          title="Oʻzimga sinov"
          sub={problem ?? "Faqat sizning Telegramʼingizga boradi"}
          disabled={!!problem}
          onClick={close(() => draft.test.mutate())}
        />
        <MenuRow
          Icon={Save}
          title={f.scheduledAt ? "Oʻzgarishni saqlash" : "Qoralamaga saqlash"}
          sub={problem ?? (f.scheduledAt ? `${dayTime(f.scheduledAt)} da yuboriladi` : "Keyin davom ettirasiz")}
          disabled={!!problem || draft.busy}
          onClick={close(() => draft.save.mutate())}
        />
        {f.id && !f.scheduledAt && (
          <MenuRow Icon={Trash2} title="Qoralamani oʻchirish" sub="Hech kimga yuborilmagan" danger onClick={() => setView("discard")} />
        )}
        {drafts.length > 0 && (
          <MenuRow Icon={FileText} title={`Qoralamalar (${drafts.length})`} sub="Saqlab qoʻyilgan eʼlonlar" onClick={() => setView("drafts")} />
        )}
      </ul>
    </PanelSheet>
  );
}

function ButtonSheet({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const { f, set } = draft;
  const [text, setText] = useState(f.buttonText ?? "");
  const [page, setPage] = useState(!f.buttonUrl ? "app:/" : f.buttonUrl.startsWith("app:") ? f.buttonUrl : LINK);
  const [url, setUrl] = useState(f.buttonUrl?.startsWith("https:") ? f.buttonUrl : "https://");
  const link = page === LINK;
  const ok = !!text.trim() && (!link || /^https:\/\/\S+\.\S+$/.test(url));
  return (
    <PanelSheet title="Xabar ostida tugma" onClose={onClose}>
      <Field label="Tugma yozuvi">
        <Input value={text} maxLength={40} placeholder="Masalan: Testni ochish" onChange={(e) => setText(e.target.value)} />
      </Field>
      <Field label="Bosilganda nima ochiladi">
        <Select value={page} onChange={(e) => setPage(e.target.value)}>
          {APP_PAGES.map(([v, l]) => (
            <option key={v} value={v}>
              Ilova: {l}
            </option>
          ))}
          <option value={LINK}>Boshqa havola (sayt, kanal)</option>
        </Select>
      </Field>
      {link && (
        <Field label="Havola" hint="https:// bilan boshlanadi">
          <Input inputMode="url" autoCapitalize="none" value={url} onChange={(e) => setUrl(e.target.value.trim())} />
        </Field>
      )}
      <Button full disabled={!ok} onClick={() => (set({ buttonText: text.trim(), buttonUrl: link ? url : page }), onClose())}>
        Qoʻshish
      </Button>
      {f.buttonUrl && (
        <Button full variant="sec" onClick={() => (set({ buttonText: null, buttonUrl: null }), onClose())}>
          Tugmasiz yuborish
        </Button>
      )}
    </PanelSheet>
  );
}

function DiscardSheet({ draft, onBack, onClose }: { draft: Draft; onBack: () => void; onClose: () => void }) {
  const { id } = draft.f;
  return (
    <PanelSheet title="Qoralama oʻchirilsinmi?" onClose={onClose}>
      <Button full variant="danger" disabled={!id || draft.discard.isPending} onClick={() => id && draft.discard.mutate(id, { onSuccess: onClose })}>
        Oʻchirish
      </Button>
      <Button full variant="sec" onClick={onBack}>
        Yoʻq, qolsin
      </Button>
    </PanelSheet>
  );
}

function DraftsSheet({ drafts, onOpen, onClose }: { drafts: readonly AnnounceRow[]; onOpen: (id: string) => void; onClose: () => void }) {
  return (
    <PanelSheet title="Qoralamalar" onClose={onClose}>
      {!drafts.length && <p className="text-[15px] text-ds-ink2">Qoralama yoʻq</p>}
      <ul>
        {drafts.map((d) => (
          <MenuRow
            key={d.id}
            Icon={FileText}
            title={d.title || plainText(d.text).slice(0, 60)}
            sub={`${d.audienceLabel} · ${dayTime(d.createdAt)}`}
            onClick={() => onOpen(d.id)}
          />
        ))}
      </ul>
    </PanelSheet>
  );
}
