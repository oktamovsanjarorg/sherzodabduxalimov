import { Card, List } from "@onatili/ui";
import { ChildSubPage, EmptyCard } from "./ChildSubPage";
import { PendingTestRow, TestRow } from "./TestsCard";

/** Farzandning sinov natijalari: tekshirilayotganlari tepada, keyin eʼlon qilinganlari */
export function ChildTestsPage() {
  return (
    <ChildSubPage title="Sinov natijalari" testId="child-tests-all">
      {(d) =>
        d.tests.length + d.pendingTests.length ? (
          <Card flush>
            <List>
              {d.pendingTests.map((t) => (
                <PendingTestRow key={t.id} test={t} />
              ))}
              {d.tests.map((t) => (
                <TestRow key={t.id} test={t} />
              ))}
            </List>
          </Card>
        ) : (
          <EmptyCard>Hali sinov natijasi yoʻq. Ustoz natijani eʼlon qilganda shu yerda chiqadi.</EmptyCard>
        )
      }
    </ChildSubPage>
  );
}
