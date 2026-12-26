import type { ChildDetail, MyExternalResult } from "@onatili/shared";
import { Card, CardHead, fmtScore, Grade, List, Row } from "@onatili/ui";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { AppLink } from "../../components/AppLink";
import { dayMonth, ymdOfIso } from "../../lib/dates";
import { P } from "../../lib/routes";

/** Tor ekranda «6-» va «dekabr» ikki qatorga ajralmasin */
const Whole = ({ children }: { children: ReactNode }) => <span className="whitespace-nowrap">{children}</span>;
const withDay = (title: string, at: string | null) =>
  at ? (
    <>
      {title}, <Whole>{dayMonth(ymdOfIso(at))}</Whole>
    </>
  ) : (
    title
  );

/** Eʼlon qilingan sinov: daraja, nom va sana, oʻrin, ball. Bosilsa natija ochiladi */
export function TestRow({ test }: { test: MyExternalResult }) {
  const navigate = useNavigate();
  return (
    <Row
      icon={test.grade ? <Grade value={test.grade} /> : undefined}
      title={withDay(test.title, test.takenAt)}
      sub={
        <>
          {test.testOnly && "Test qismi, "}
          {test.participants} kishidan <Whole>{test.rank}-oʻrin</Whole>
        </>
      }
      value={test.scaledScore !== null ? fmtScore(test.scaledScore) : `${Math.round(test.percent)}%`}
      chevron
      onClick={() => navigate(P.test(test.id))}
    />
  );
}

/** Topshirilgan, natijasi hali eʼlon qilinmagan sinov */
export function PendingTestRow({ test }: { test: ChildDetail["pendingTests"][number] }) {
  return <Row title={withDay(test.title, test.takenAt)} sub="Natija ustoz tekshirgach chiqadi" />;
}

/** Sinov natijalari: oxirgi ikkitasi (va tekshirilayotgani). Qolgani «Hammasi»da */
export function TestsCard({ child }: { child: ChildDetail }) {
  const pending = child.pendingTests.slice(0, 1);
  const tests = child.tests.slice(0, 2);
  const any = pending.length + tests.length > 0;
  return (
    <Card flush data-testid="child-tests">
      <CardHead title="Sinov natijalari" className="!mb-0 px-4 pb-1 pt-4" right={any ? <AppLink to={P.tests}>Hammasi</AppLink> : undefined} />
      {any ? (
        <List>
          {pending.map((t) => (
            <PendingTestRow key={t.id} test={t} />
          ))}
          {tests.map((t) => (
            <TestRow key={t.id} test={t} />
          ))}
        </List>
      ) : (
        <p className="px-4 pb-4 text-ds-sm text-ds-ink2">Hali sinov natijasi yoʻq. Ustoz natijani eʼlon qilganda shu yerda chiqadi.</p>
      )}
    </Card>
  );
}
