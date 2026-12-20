import type { ExternalTestDetail } from "@onatili/shared";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { ConfirmButton, Modal } from "../components/ui";
import { api, errMsg } from "../lib/api";
import { useToast } from "../lib/toast";

type Draft = { text: string; annul: boolean };
type Drafts = Record<number, Draft>;

const NO_LETTERS =
  "Bu test kalit harflarisiz yuklangan (yangi imkoniyatdan oldin). Skaner faylini «Natijalarni import qilish» oynasida shu testni tanlab bir marta qayta yuklang, keyin kalitni shu yerda tahrirlash mumkin.";
const CONFIRM =
  "Test bali yangi kalit bilan qayta hisoblanadi: baʼzi oʻquvchilarning bali pasayishi mumkin. Kiritilgan esse ballari saqlanadi, oʻquvchilarga xabar bormaydi.";

/** Hozirgi saqlangan holatdan boshlang'ich qoralama */
function initial(t: ExternalTestDetail): Drafts {
  const d: Drafts = {};
  for (let q = 1; q <= t.questionCount; q++) {
    const e = t.keyEdits[String(q)];
    d[q] = { text: e && e !== "annul" ? e : "", annul: e === "annul" };
  }
  return d;
}

/** Qoralamadagi istalgan kalit: "annul", harflar yoki null (skaner kaliti) */
function wanted(t: ExternalTestDetail, q: number, d: Draft): string | null {
  if (d.annul) return "annul";
  const k = d.text.replace(/[^A-Za-z]/g, "").toUpperCase();
  return k && k !== t.answerKey[q - 1] ? k : null;
}

/** Faqat o'zgargan savollar (saqlangan holatga nisbatan) */
export function diffChanges(t: ExternalTestDetail, drafts: Drafts) {
  const out: { q: number; key: string | null }[] = [];
  for (let q = 1; q <= t.questionCount; q++) {
    const w = wanted(t, q, drafts[q]);
    if (w !== (t.keyEdits[String(q)] ?? null)) out.push({ q, key: w });
  }
  return out;
}

function KeyRow({ t, q, d, onChange }: { t: ExternalTestDetail; q: number; d: Draft; onChange: (d: Draft) => void }) {
  const orig = t.answerKey[q - 1];
  const stat = t.stats.questions.find((s) => s.q === q);
  const edited = wanted(t, q, d) !== null;
  return (
    <li className={`flex items-center gap-3 px-3 py-1.5 text-sm ${edited ? "bg-amber-50" : ""}`}>
      <b className="w-8">{q}</b>
      <span className="w-16 text-ink-3">{orig ? `kalit ${orig}` : "yozma"}</span>
      <span className="w-14 text-xs text-ink-3">{stat ? `${Math.round(stat.correctPct)}%` : ""}</span>
      {orig ? (
        <input
          className="input h-8 w-24 py-0"
          value={d.text}
          disabled={d.annul}
          maxLength={6}
          placeholder={t.keyEdits[String(q)] && !d.text ? t.keyEdits[String(q)] : orig}
          aria-label={`${q}-savol yangi kaliti`}
          onChange={(e) => onChange({ ...d, text: e.target.value })}
        />
      ) : (
        <span className="w-24" />
      )}
      <label className="flex items-center gap-1.5">
        <input type="checkbox" checked={d.annul} onChange={(e) => onChange({ ...d, annul: e.target.checked })} /> Bekor
      </label>
    </li>
  );
}

export function KeyModal({ t, onClose, onDone }: { t: ExternalTestDetail; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [drafts, setDrafts] = useState<Drafts>(() => initial(t));
  const changes = t.answerKey.length ? diffChanges(t, drafts) : [];
  const save = useMutation({
    mutationFn: () => api.externalKey(t.id, changes),
    onSuccess: (r) => (toast(`Qayta hisoblandi: ${r.raised} ta oshdi, ${r.lowered} ta pasaydi`), onDone(), onClose()),
    onError: (e) => toast(errMsg(e), "error"),
  });
  const footer = (
    <>
      <button className="btn-secondary" onClick={onClose}>
        Yopish
      </button>
      {t.answerKey.length > 0 && (
        <ConfirmButton className="btn-primary" title="Saqlash" label={CONFIRM} onConfirm={() => changes.length && save.mutate()}>
          Saqlash va qayta hisoblash{changes.length ? ` (${changes.length})` : ""}
        </ConfirmButton>
      )}
    </>
  );
  return (
    <Modal wide title="Kalitni tahrirlash" onClose={onClose} footer={footer}>
      {t.answerKey.length === 0 ? (
        <p className="text-sm text-ink-3">{NO_LETTERS}</p>
      ) : (
        <>
          <p className="mb-2 text-xs text-ink-3">
            Savol · skaner kaliti · toʻgʻri javob ulushi · yangi kalit (harflar, masalan B yoki AC) · «Bekor»: savol hammaga toʻgʻri hisoblanadi. Boʻsh maydon:
            skaner kaliti.
          </p>
          <ul className="max-h-96 divide-y divide-line overflow-y-auto rounded-lg border border-line">
            {Array.from({ length: t.questionCount }, (_, i) => i + 1).map((q) => (
              <KeyRow key={q} t={t} q={q} d={drafts[q]} onChange={(d) => setDrafts((s) => ({ ...s, [q]: d }))} />
            ))}
          </ul>
        </>
      )}
    </Modal>
  );
}
