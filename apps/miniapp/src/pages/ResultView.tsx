import type { AttemptResult } from "@onatili/shared";
import { showsPoints } from "@onatili/shared";
import { Button, Card, Note, Segment } from "@onatili/ui";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { InnerPage } from "../components/InnerPage";
import { ApiError, api } from "../lib/api";
import { MilliyCard } from "./attempt/MilliyCard";
import { QuestionReview } from "./attempt/QuestionReview";
import { ResultSummary } from "./attempt/ResultSummary";

const FILTERS = [
  { value: "all", label: "Hammasi" },
  { value: "wrong", label: "Faqat xatolar" },
] as const;

/** Test natijasi: ixcham xulosa va har savolning tahlili */
export function ResultView({ result }: { result: AttemptResult }) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<"all" | "wrong">("all");
  const back = () => navigate(-1);

  const retry = useMutation({
    mutationFn: () => api.startTest(result.testId),
    onSuccess: (a) => navigate(`/attempt/${a.id}`, { replace: true }),
  });

  const list = filter === "wrong" ? result.questions.filter((q) => !q.isCorrect && !q.pending) : result.questions;
  const points = showsPoints(result);

  return (
    <InnerPage
      back={back}
      testId="attempt-result"
      foot={
        <div className="flex gap-2">
          <Button variant="sec" full={!result.canRetake} onClick={back}>
            Orqaga
          </Button>
          {result.canRetake && (
            <Button full disabled={retry.isPending} onClick={() => retry.mutate()}>
              Qayta topshirish
            </Button>
          )}
        </div>
      }
    >
      {retry.isError && <Note tone="bad">{retry.error instanceof ApiError ? retry.error.message : "Internetni tekshirib, qayta urinib koʻring."}</Note>}
      <ResultSummary result={result} />
      {result.milliy && <MilliyCard m={result.milliy} />}
      <h2 className="sr-only">Javoblar tahlili</h2>
      <Segment label="Qaysi savollar" options={FILTERS} value={filter} onChange={setFilter} />
      {list.length === 0 && <Card className="text-center text-ds-ink2">Xato yoʻq</Card>}
      {list.map((q) => (
        <QuestionReview key={q.id} q={q} n={result.questions.indexOf(q) + 1} milliy={!!result.milliy} showPoints={points} />
      ))}
    </InnerPage>
  );
}
