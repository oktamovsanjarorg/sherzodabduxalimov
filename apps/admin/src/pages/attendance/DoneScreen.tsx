import { quietUntil, type AttendanceNotifyResult } from "@onatili/shared";
import { Button, Card, CardHead, Hero, List, Note, PageHead, Row } from "@onatili/ui";
import { Phone } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { LinkRow } from "../../components/LinkRow";
import { R } from "../../lib/routes";
import { absentSub, hasParent, isExcused, type DayRow, type Mark } from "./marks";

const PREVIEW = 8;

/** Saqlash yakuni (maket panel-03, «Saqlangandan keyin»): kim kelmadi va kimning ota-onasi ulanmagan */
export function DoneScreen({
  title,
  rows,
  marks,
  sent,
  sendError,
  onBack,
}: {
  title: string;
  rows: DayRow[];
  marks: Record<string, Mark>;
  sent: AttendanceNotifyResult | null;
  sendError: boolean;
  onBack: () => void;
}) {
  const [all, setAll] = useState(false);
  const navigate = useNavigate();
  const absent = rows.filter((r) => !marks[r.student.studentId]?.present);
  const noParent = rows.filter((r) => !hasParent(r.student));
  const shown = all ? noParent : noParent.slice(0, PREVIEW);
  return (
    <div className="flex flex-col gap-3 md:gap-4" data-testid="att-done">
      <PageHead title="Saqlandi" sub={title} />
      <Hero>
        <p className="font-ds-serif text-[24px] font-semibold">
          {rows.length - absent.length} keldi, {absent.length} kelmadi
        </p>
        <p className="text-ds-sm opacity-85">
          {sendError
            ? "Xabar yuborilmadi: keyinroq «Yuborish» tugmasini bosing."
            : sent?.students
              ? `${sent.students} ota-onaga xabar yuborildi.`
              : sent?.asking
                ? ""
                : "Yuboriladigan xabar yoʻq."}{" "}
          {noParent.length ? `${noParent.length} oʻquvchida ota-ona ulanmagan.` : "Hammasida ota-ona ulangan."}
        </p>
        {sent?.asking ? (
          <p className="text-ds-sm opacity-85">
            {sent.asking} kelmaganning sababini bot {quietUntil() ? "ertalab" : "5 daqiqadan keyin"} soʻraydi. Adashgan boʻlsangiz, hozir tuzating.
          </p>
        ) : null}
      </Hero>
      {absent.length > 0 && (
        <Card flush>
          <div className="px-4 pt-4">
            <CardHead title="Kelmaganlar" />
          </div>
          <List>
            {absent.map((r) => (
              <Row
                key={r.student.studentId}
                title={r.student.name}
                sub={isExcused(r) || r.reason ? absentSub(r) : undefined}
                value={
                  r.student.phone ? (
                    <a
                      href={`tel:${r.student.phone}`}
                      aria-label={`${r.student.name}ga qoʻngʻiroq`}
                      className="grid size-11 place-items-center rounded-ds-ctl bg-ds-soft text-ds-brand-ink"
                    >
                      <Phone size={18} />
                    </a>
                  ) : undefined
                }
              />
            ))}
          </List>
        </Card>
      )}
      {noParent.length > 0 && (
        <Card flush>
          <div className="px-4 pt-4">
            <CardHead title={`Ota-onasi ulanmagan (${noParent.length})`} />
            <Note tone="warn" className="mb-1">
              Ularning ota-onasiga davomat xabari bormaydi. Kartasini ochib, ota-onani ulang.
            </Note>
          </div>
          <List>
            {shown.map((r) => (
              <LinkRow
                key={r.student.studentId}
                to={R.student(r.student.userId)}
                title={r.student.name}
                sub={r.student.parents.length ? "Tekshirilmoqda" : "Ota-ona yoʻq"}
              />
            ))}
          </List>
          {noParent.length > PREVIEW && (
            <div className="p-3">
              <Button variant="sec" size="sm" full onClick={() => setAll(!all)}>
                {all ? "Kamroq koʻrsatish" : `Hammasi (${noParent.length})`}
              </Button>
            </div>
          )}
        </Card>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="sec" onClick={() => navigate(R.grading)}>
          Guruh essesi
        </Button>
        <Button variant="sec" onClick={() => navigate(R.payments)}>
          Toʻlov oldi
        </Button>
      </div>
      <Button variant="sec" onClick={onBack}>
        Davomatga qaytish
      </Button>
    </div>
  );
}
