import type { OfflineEssayDetail } from "@onatili/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { errMsg } from "../lib/api";
import { offlineApi } from "../lib/offline-essay-api";
import { useToast } from "../lib/toast";
import { VoicePlayer, VoiceRecorder } from "./VoiceRecorder";

/**
 * Offline esse uchun ustozning ovozli izohi. Baho bilan birga saqlanadi; avval baholangan bo'lsa,
 * bahoni o'zgartirmasdan faqat ovozni yuborish mumkin. Test e'lon qilinmagan bo'lsa o'quvchiga e'londa boradi.
 */
export function OfflineEssayVoice({ d, value, onChange }: { d: OfflineEssayDetail; value: Blob | null; onChange: (b: Blob | null) => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const send = useMutation({
    mutationFn: (audio: Blob) => offlineApi.uploadVoice(d.resultId, audio),
    onSuccess: () => (
      toast(d.published ? "Ovozli izoh oʻquvchiga yuborildi" : "Ovozli izoh saqlandi: natija eʼlon qilinganda oʻquvchiga boradi"),
      onChange(null),
      qc.invalidateQueries({ queryKey: ["offline-essay", d.resultId] })
    ),
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <div className="space-y-2">
      {d.voice && !value && (
        <div className="rounded-lg border border-line p-3">
          <p className="mb-1 text-xs font-bold text-ink-3">Saqlangan ovozli izoh</p>
          <VoicePlayer voice={d.voice} held={!d.published} />
        </div>
      )}
      <VoiceRecorder value={value} onChange={onChange} />
      {!d.published && <p className="text-xs text-ink-3">Natija hali eʼlon qilinmagan: ovozli izoh oʻquvchiga «Xabar yuborish» bosilganda boradi.</p>}
      {d.essayScore != null && value && (
        <button className="btn-secondary btn-sm" disabled={send.isPending} onClick={() => send.mutate(value)}>
          Bahoni oʻzgartirmasdan faqat ovozni yuborish
        </button>
      )}
    </div>
  );
}
