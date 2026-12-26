import { formatScore } from "@onatili/shared";
import { Card, Chips, List } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { Trophy } from "lucide-react";
import { useState } from "react";
import { LinkRow } from "../../components/LinkRow";
import { Badge, Empty, NoMatch, Spinner } from "../../components/ui";
import { api } from "../../lib/api";
import { R } from "../../lib/routes";
import { matches } from "../../lib/search";
import { FindBox } from "./parts";
import { tone } from "./tone";

const DAYS = [
  { value: "30", label: "30 kun" },
  { value: "90", label: "90 kun" },
  { value: "365", label: "1 yil" },
  { value: "0", label: "Hammasi" },
] as const;

/** Hamma sinovlar boʻyicha reyting */
export function Ranking() {
  const [days, setDays] = useState<(typeof DAYS)[number]["value"]>("90");
  const [find, setFind] = useState("");
  const q = useQuery({ queryKey: ["external-ranking", days], queryFn: () => api.externalRanking(Number(days)) });
  // O'rin raqami butun reytingdagi o'rni bo'lib qoladi (qidiruvda ham)
  const ranked = (q.data ?? []).map((r, i) => ({ r, i })).filter(({ r }) => matches(find, r.name, r.groupName));
  return (
    <>
      <Chips className="max-[359px]:!gap-1.5 max-[359px]:[&>button]:px-2.5" label="Davr" options={DAYS} value={days} onChange={setDays} />
      <FindBox value={find} onChange={setFind} label="Oʻquvchi yoki guruh" />
      {q.isPending && <Spinner className="text-ds-ink2" />}
      {q.data?.length === 0 && <Empty title="Reyting uchun natija yoʻq" />}
      {!!q.data?.length && !ranked.length && <NoMatch q={find} onClear={() => setFind("")} />}
      {ranked.length > 0 && (
        <Card flush>
          <List>
            {ranked.map(({ r, i }) => (
              <LinkRow
                key={r.studentId}
                to={R.student(r.studentId)}
                icon={
                  i < 3 ? <Trophy size={18} className="text-ds-gold" aria-label={`${i + 1}-oʻrin`} /> : <span className="font-[650] text-ds-ink2">{i + 1}</span>
                }
                title={r.name}
                sub={`${r.groupName ? `${r.groupName}, ` : ""}${r.tests} ta test, eng yaxshisi ${formatScore(r.best)}%, oxirgisi ${formatScore(r.last)}%`}
                value={<Badge tone={tone(r.avgPercent)}>{formatScore(r.avgPercent)}%</Badge>}
              />
            ))}
          </List>
        </Card>
      )}
    </>
  );
}
