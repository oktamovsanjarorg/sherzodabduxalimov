import type { GradingSource } from "@onatili/shared";
import { Card, CardHead } from "@onatili/ui";
import { useState } from "react";
import { Link } from "react-router-dom";
import { R } from "../../lib/routes";

type Source = Extract<GradingSource, { kind: "TEST" | "GROUP_ESSAY" }>;
/** Navbat pastga surilib ketmasin: qolganlari «Yana» bilan ochiladi */
const SHORT = 3;

const left = (s: Source) =>
  [s.waiting ? `${s.waiting} ta baholanmagan` : "", s.noPages ? `${s.noPages} ta oʻquvchida varaq yoʻq` : ""].filter(Boolean).join(", ");

function SourceRow({ s }: { s: Source }) {
  const test = s.kind === "TEST";
  return (
    <li>
      <Link to={test ? `${R.gradingTests}?test=${s.id}` : `${R.gradingGroups}?batch=${s.id}`} className="block min-h-[44px] py-1.5">
        <span className="block font-[550] [overflow-wrap:anywhere]">{test ? s.title : s.groupName}</span>
        {!test && <span className="block truncate text-ds-sm text-ds-ink2">{s.title}</span>}
        <span className="block text-ds-sm text-ds-ink2">{left(s)}</span>
      </Link>
    </li>
  );
}

/** Varaq yuklash, AIʼga yuborish va eʼlon qilish shu yerdan (qogʻoz sinov, guruh essesi) */
export function Sources({ sources }: { sources: GradingSource[] }) {
  const [all, setAll] = useState(false);
  const list = sources.filter((s): s is Source => s.kind === "TEST" || s.kind === "GROUP_ESSAY");
  return (
    <Card>
      <CardHead
        title="Varaq yuklash va eʼlon"
        right={
          <Link to={R.gradingGroups} className="text-ds-sm font-semibold text-ds-brand-ink">
            Guruh essesi
          </Link>
        }
      />
      <ul className="flex flex-col">
        {(all ? list : list.slice(0, SHORT)).map((s) => (
          <SourceRow key={s.id} s={s} />
        ))}
      </ul>
      {!list.length && <p className="text-ds-sm text-ds-ink2">Hozir varaq yuklanadigan sinov yoki guruh essesi yoʻq.</p>}
      {!all && list.length > SHORT && (
        <button type="button" onClick={() => setAll(true)} className="min-h-[44px] text-ds-sm font-semibold text-ds-brand-ink">
          Yana {list.length - SHORT} ta
        </button>
      )}
    </Card>
  );
}
