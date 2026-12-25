import { countMarks, type TextMark } from "@onatili/shared";
import { Note } from "@onatili/ui";
import { MarkCounts, TextAnnotator } from "../../components/Annotate";
import { OfflineTranscript } from "../OfflineTranscript";
import type { GradeDraft, GradeItem } from "./item";

/** «Matn»: AI oʻqigan matn (qogʻoz sinovda varaq bilan solishtiriladi), ilovadagi esse matni (xato belgilanadi) yoki oddiy matn */
export function TextPane({ item, draft, onChange }: { item: GradeItem; draft: GradeDraft; onChange: (d: GradeDraft) => void }) {
  if (!item.text) return <Note tone="warn">Matn yoʻq: AI varaqni oʻqiy olmagan yoki hali oʻqimagan. Varaqqa qarab baholang.</Note>;
  if (item.transcriptBase && draft.transcript)
    return <OfflineTranscript aiText={item.transcriptBase} value={draft.transcript} onChange={(transcript) => onChange({ ...draft, transcript })} />;
  if (item.markableText) {
    const marks: TextMark[] = draft.textMarks ?? [];
    return (
      <div className="flex flex-col gap-2">
        <div className="max-h-[55vh] overflow-y-auto">
          <TextAnnotator text={item.text} value={marks} onChange={(textMarks) => onChange({ ...draft, textMarks })} />
        </div>
        <MarkCounts counts={countMarks({ pages: [], text: marks })} />
      </div>
    );
  }
  return <p className="whitespace-pre-wrap rounded-ds-card bg-ds-well p-3 text-[15px] leading-relaxed">{item.text}</p>;
}
