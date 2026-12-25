import { type ExternalTestSummary, formatScore, sinovDay, sinovTodo } from "@onatili/shared";
import { Button, Card, List, PageHead, Segment } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { FileSpreadsheet, Upload } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { LinkRow } from "../components/LinkRow";
import { Empty, Spinner } from "../components/ui";
import { api } from "../lib/api";
import { fmtDate } from "../lib/format";
import { R } from "../lib/routes";
import { matches } from "../lib/search";
import { StudentFind } from "./ExternalFind";
import { ImportModal } from "./ExternalImport";
import { FindBox, SinovBody } from "./sinov/parts";
import { Ranking } from "./sinov/Ranking";

const TABS = [
  { value: "tests", label: "Testlar" },
  { value: "ranking", label: "Reyting" },
] as const;

/** Testlar (qogʻoz sinovlar): natija yuklash, roʻyxat, reyting */
export function ExternalTestsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]["value"]>("tests");
  const [importing, setImporting] = useState(false);
  const navigate = useNavigate();
  return (
    <SinovBody>
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="min-w-0 flex-1">
          <PageHead title="Testlar" sub="Qogʻozda oʻtkazilgan sinovlar" />
        </div>
        <Button onClick={() => setImporting(true)}>
          <Upload size={18} aria-hidden="true" /> Sinov natijasini yuklash
        </Button>
      </div>
      <Segment label="Koʻrinish" className="md:w-[460px]" options={TABS} value={tab} onChange={setTab} />
      {tab === "ranking" ? <Ranking /> : <Tests />}
      {importing && <ImportModal onClose={() => setImporting(false)} onDone={(id) => navigate(R.test(id))} />}
    </SinovBody>
  );
}

function Tests() {
  const [find, setFind] = useState("");
  const q = useQuery({ queryKey: ["external"], queryFn: api.externalTests });
  const all = q.data?.tests ?? [];
  // Sana qatorda «22-dekabr», eski yozuvda «22.12.2026»: ikkalasi bilan ham topiladi
  const tests = all.filter((t) => matches(find, t.title, t.code, t.subject, t.takenAt ? fmtDate(t.takenAt) : null, sinovDay(t.takenAt)));
  return (
    <>
      {q.isPending && <Spinner className="text-ds-ink2" />}
      {q.data && !all.length && (
        <Empty Icon={FileSpreadsheet} title="Hali sinov yoʻq" hint="«Sinov natijasini yuklash» tugmasini bosing va natijalar faylini tanlang." />
      )}
      {all.length > 0 && <FindBox value={find} onChange={setFind} label="Test nomi, sanasi yoki oʻquvchi ismi" />}
      {tests.length > 0 && (
        <Card flush>
          <List>
            {tests.map((t) => (
              <TestRow key={t.id} t={t} />
            ))}
          </List>
        </Card>
      )}
      {all.length > 0 && <StudentFind q={find} noTests={!tests.length} onClear={() => setFind("")} />}
    </>
  );
}

/** Sana, oʻquvchi soni, oʻrtacha; ostida faqat bajarilmagan ish */
function TestRow({ t }: { t: ExternalTestSummary }) {
  const facts = [sinovDay(t.takenAt), `${t.participants} oʻquvchi`, t.avgPercent != null ? `oʻrtacha\u00a0${formatScore(t.avgPercent)}%` : null];
  const todo = sinovTodo(t);
  return (
    <LinkRow
      to={R.test(t.id)}
      title={<span className="break-words">{t.title}</span>}
      sub={
        <>
          {facts.filter(Boolean).join(", ")}
          {todo.length > 0 && <span className="block font-semibold text-ds-gold">{todo.join(", ")}</span>}
        </>
      }
    />
  );
}
