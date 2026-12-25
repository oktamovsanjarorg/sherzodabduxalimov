import { type ExternalTestDetail, formatScore, placeLabel } from "@onatili/shared";
import { Card } from "@onatili/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { FileText, Link2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Badge, Modal, NoMatch, Spinner } from "../../components/ui";
import { api, errMsg } from "../../lib/api";
import { matches } from "../../lib/search";
import { useToast } from "../../lib/toast";
import { ResultCardModal } from "../ExternalMilliy";
import { CardImageButton } from "../ExternalShare";
import { FindBox } from "./parts";
import { tone } from "./tone";

/** Oʻquvchilar natijalari: qidiruv, topilmaganlar, karta va bogʻlash */
export function Results({ t, onChanged }: { t: ExternalTestDetail; onChanged: () => void }) {
  const [linking, setLinking] = useState<ExternalTestDetail["rows"][number] | null>(null);
  const [showUnmatched, setShowUnmatched] = useState(false);
  const [card, setCard] = useState<ExternalTestDetail["rows"][number] | null>(null);
  const [find, setFind] = useState("");
  const unlinked = t.participants - t.matched;
  const rows = (showUnmatched ? t.rows.filter((r) => !r.student) : t.rows).filter((r) => matches(find, r.name, r.username, r.student?.name, r.grade));
  return (
    <Card flush>
      <div className="flex flex-wrap items-center gap-2 px-4 pt-4 sm:px-5">
        <h2 className="flex-1 text-ds-h2 font-[650]">Natijalar</h2>
        {unlinked > 0 && (
          <button
            className={`btn-sm btn ${showUnmatched ? "border border-amber-500/25 bg-amber-100 text-amber-800" : "btn-secondary"}`}
            onClick={() => setShowUnmatched(!showUnmatched)}
          >
            Topilmaganlar ({unlinked})
          </button>
        )}
        <FindBox className="w-full sm:w-64" value={find} onChange={setFind} label="Ism yoki @username" />
      </div>
      {find.trim() && !rows.length && (
        <div className="p-4">
          <NoMatch q={find} onClear={() => setFind("")} />
        </div>
      )}
      <ul className="mt-3 divide-y divide-line border-t border-line">
        {rows.map((r) => (
          <ResultRow key={r.id} t={t} r={r} onCard={() => setCard(r)} onLink={() => setLinking(r)} />
        ))}
      </ul>
      {card && <ResultCardModal t={t} row={card} onClose={() => setCard(null)} />}
      {linking && <LinkModal testId={t.id} row={linking} onClose={() => setLinking(null)} onDone={onChanged} />}
    </Card>
  );
}

type ResultRowData = ExternalTestDetail["rows"][number];

/** Natija ballari bir qatorda: esse yo'q bo'lsa test bali umumiy ball bilan bir xil, takrorlanmaydi */
function scoreLine(r: ResultRowData) {
  const essay = r.essayScore != null;
  const test = r.testScore != null && (essay || r.scaledScore == null) ? ` · test ${formatScore(r.testScore)}` : "";
  return `${r.correct} toʻgʻri · ${r.wrong} xato · ${r.blank} boʻsh${test}${essay ? ` · esse ${formatScore(r.essayScore ?? 0)}/24` : ""}${
    r.scaledScore != null ? ` · ${formatScore(r.scaledScore)} ball` : ""
  }${r.grade ? ` · ${r.grade}` : ""}`;
}

/** Telefonda: ism va foiz bir qatorda, ballar ostida to'liq kenglikda, amallar pastda (sig'masa keyingi qatorga o'tadi) */
function ResultRow({ t, r, onCard, onLink }: { t: ExternalTestDetail; r: ResultRowData; onCard: () => void; onLink: () => void }) {
  const badge = <Badge tone={tone(r.percent)}>{formatScore(r.percent)}%</Badge>;
  const btn = "btn-ghost btn-sm gap-1.5 px-2.5 sm:h-9 sm:w-9 sm:p-0";
  return (
    <li className="flex flex-wrap items-start gap-x-2 gap-y-1.5 px-4 py-3 sm:flex-nowrap sm:items-center sm:gap-3 sm:px-5">
      <span className="w-6 shrink-0 text-center font-bold leading-6 text-ink-3 sm:w-7">{r.rank}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 break-words font-semibold sm:truncate">
            {r.student ? (
              <Link to={`/students/${r.student.id}`} className="hover:underline">
                {r.student.name}
              </Link>
            ) : (
              r.name
            )}
            {r.student && r.student.name !== r.name && <span className="ml-1.5 text-xs font-normal text-ink-4">testda: {r.name}</span>}
          </p>
          <span className="shrink-0 sm:hidden">{badge}</span>
        </div>
        <p className="mt-0.5 break-words text-xs text-ink-3 sm:truncate">
          {scoreLine(r)}
          {!r.student && r.outsider && <span className="text-ink-4"> · roʻyxatda yoʻq (begona)</span>}
          {!r.student && !r.outsider && <span className="text-amber-700"> · platformada topilmadi</span>}
        </p>
      </div>
      <div className="order-last flex w-full flex-wrap gap-1 pl-6 sm:order-none sm:w-auto sm:flex-nowrap sm:pl-0">
        {t.rasch && (
          <button className={btn} onClick={onCard} title="Natija kartasi" aria-label="Natija kartasi">
            <FileText size={15} />
            <span className="sm:hidden">Karta</span>
          </button>
        )}
        <CardImageButton t={t} row={r} className={btn} />
        <button className={btn} onClick={onLink} title="Oʻquvchiga bogʻlash yoki uzish" aria-label="Oʻquvchiga bogʻlash yoki uzish">
          <Link2 size={15} />
          <span className="sm:hidden">Bogʻlash</span>
        </button>
      </div>
      <span className="hidden shrink-0 sm:inline-flex">{badge}</span>
    </li>
  );
}

function LinkModal({ testId, row, onClose, onDone }: { testId: string; row: ExternalTestDetail["rows"][number]; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [q, setQ] = useState(row.name);
  const roster = useQuery({ queryKey: ["roster", "", ""], queryFn: () => api.roster("", "") });
  const save = useMutation({
    mutationFn: (v: { studentId: string | null; outsider?: boolean }) => api.externalLink(testId, row.id, v.studentId, v.outsider),
    onSuccess: (_, v) => (toast(v.outsider ? "Roʻyxatda yoʻq deb belgilandi" : v.studentId ? "Bogʻlandi" : "Bogʻlanish uzildi"), onDone(), onClose()),
    onError: (e) => toast(errMsg(e), "error"),
  });
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = (roster.data ?? []).filter((s) => words.every((w) => `${s.name} ${s.username ?? ""}`.toLowerCase().includes(w))).slice(0, 30);
  return (
    <Modal title={`«${row.name}» kim?`} onClose={onClose}>
      <input className="input mb-3" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ism yoki @username" />
      {roster.isPending && <Spinner className="text-ink-4" />}
      <ul className="divide-y divide-line">
        {list.map((s) => (
          <li key={s.studentId}>
            <button
              className="flex w-full items-center gap-3 px-2 py-2.5 text-left hover:bg-surface-2"
              disabled={save.isPending}
              onClick={() => save.mutate({ studentId: s.studentId })}
            >
              <span className="min-w-0 flex-1 truncate font-semibold">{s.name}</span>
              <span className="text-xs text-ink-3">{placeLabel(s)}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        {!row.student && !row.outsider && (
          <button className="btn-secondary btn-sm" onClick={() => save.mutate({ studentId: null, outsider: true })}>
            Roʻyxatda yoʻq (begona)
          </button>
        )}
        {(row.student || row.outsider) && (
          <button className="btn-secondary btn-sm" onClick={() => save.mutate({ studentId: null })}>
            Bogʻlanishni uzish
          </button>
        )}
      </div>
    </Modal>
  );
}
