import { type ExternalTestDetail, sinovDay } from "@onatili/shared";
import { IconButton } from "@onatili/ui";
import { ArrowLeft, Download, PenLine, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { ConfirmButton } from "../../components/ui";
import { R } from "../../lib/routes";
import { KeyButton, MergeButton } from "../ExternalKey";
import { RegradeButton } from "../ExternalPublish";

/** Bitta sinovning boshi: nomi, yuklab olish va oʻchirish; milliy shkalali sinovda ballar bilan ishlash tugmalari */
export function TestHead({
  t,
  onDone,
  onEssay,
  onShare,
  onRemove,
}: {
  t: ExternalTestDetail;
  onDone: () => void;
  onEssay: () => void;
  onShare: () => void;
  onRemove: () => void;
}) {
  const essays = t.rows.filter((r) => r.essayScore != null).length;
  return (
    <>
      <Link to={R.tests} className="inline-flex min-h-[40px] items-center gap-1.5 self-start px-1 text-[14px] font-semibold text-ds-brand-ink">
        <ArrowLeft size={17} aria-hidden="true" /> Testlar
      </Link>
      {/* Oʻchirish soʻrovi sigʻmasa, keyingi qatorga oʻtadi */}
      <header className="-mt-2 flex flex-wrap items-center justify-end gap-2 px-1">
        <div className="min-w-0 flex-1 basis-40">
          <h1 className="break-words font-ds-serif text-ds-h1 font-semibold tracking-[-0.01em] lg:text-ds-h1-lg">{t.title}</h1>
          <p className="text-ds-sm text-ds-ink2">
            {[sinovDay(t.takenAt), `${t.questionCount} savol`, `${t.participants} oʻquvchi`].filter(Boolean).join(", ")}
          </p>
        </div>
        <IconButton fill label="Yuklab olish" title="Yuklab olish" disabled={!t.participants} onClick={onShare} className="disabled:opacity-45">
          <Download size={19} aria-hidden="true" />
        </IconButton>
        <ConfirmButton
          label="Oʻchirilganlarga oʻtkazilsinmi? 30 kun ichida tiklash mumkin"
          className="grid size-11 flex-none place-items-center rounded-ds-ctl bg-ds-pen-soft text-ds-pen"
          onConfirm={onRemove}
        >
          <Trash2 size={18} aria-hidden="true" />
        </ConfirmButton>
      </header>
      {t.rasch && (
        <div className="flex flex-wrap gap-2 max-sm:[&>*]:h-10 max-sm:[&>*]:px-3 max-sm:[&>*]:text-sm">
          <button className="btn-secondary" onClick={onEssay}>
            <PenLine size={15} /> Esse ballari{essays ? ` (${essays}/${t.participants})` : ""}
          </button>
          <RegradeButton t={t} onDone={onDone} />
          <KeyButton t={t} onDone={onDone} />
          <MergeButton t={t} onDone={onDone} />
        </div>
      )}
    </>
  );
}
