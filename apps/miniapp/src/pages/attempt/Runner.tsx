import type { AttemptState } from "@onatili/shared";
import { Button, Note } from "@onatili/ui";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { InnerPage } from "../../components/InnerPage";
import { useCountdown } from "../../lib/hooks";
import { confirmDialog } from "../../lib/telegram";
import { AnswerInput } from "./AnswerInput";
import { AttemptHead } from "./AttemptHead";
import { QuestionCard } from "./QuestionCard";
import { QuestionMap } from "./QuestionMap";
import { isAnswered, useAttempt } from "./useAttempt";

/** Test ishlash: bitta ekranda bitta savol, «Oldingi» va «Keyingi savol» doim pastda */
export function Runner({ state }: { state: AttemptState }) {
  const navigate = useNavigate();
  const qs = state.questions;
  const { answers, index, submitting, saveError, flush, submit, choose, typeText, go } = useAttempt(state);
  const [showMap, setShowMap] = useState(false);
  const timerRef = useCountdown(state.deadlineAt, state.serverNow, () => submit(true));

  const back = async () => {
    await flush();
    if (state.deadlineAt) {
      const ok = await confirmDialog("Chiqsangiz ham vaqt toʻxtamaydi. Chiqasizmi?");
      if (!ok) return;
    }
    navigate(-1);
  };

  const q = qs[index];
  // Milliy sertifikat: savol ballari ko'rsatilmaydi, ballni Rasch modeli beradi
  const milliy = state.gradingScale === "MILLIY_SERTIFIKAT";

  return (
    <InnerPage
      back={back}
      testId="attempt"
      foot={
        <div className="flex gap-2">
          <Button variant="sec" disabled={index === 0} onClick={() => go(index - 1)}>
            Oldingi
          </Button>
          {index === qs.length - 1 ? (
            <Button full disabled={submitting} onClick={() => submit()}>
              {submitting ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : null}
              Yakunlash
            </Button>
          ) : (
            <Button full onClick={() => go(index + 1)}>
              Keyingi savol
            </Button>
          )}
        </div>
      }
    >
      <AttemptHead
        title={state.testTitle}
        index={index}
        total={qs.length}
        answered={qs.filter((x) => isAnswered(answers[x.id])).length}
        points={milliy ? null : q.points}
        timerRef={state.deadlineAt ? timerRef : null}
        onMap={() => setShowMap(true)}
      />
      {saveError && <Note tone="bad">{saveError}</Note>}
      <QuestionCard key={`q-${q.id}`} q={q} passageIsNew={Boolean(q.passage) && qs[index - 1]?.passage?.id !== q.passage?.id} />
      <AnswerInput key={`a-${q.id}`} q={q} answer={answers[q.id]} onChoose={choose} onText={typeText} milliy={milliy} />
      <QuestionMap
        open={showMap}
        questions={qs}
        answers={answers}
        current={index}
        onPick={(i) => {
          go(i);
          setShowMap(false);
        }}
        onClose={() => setShowMap(false)}
        onSubmit={() => {
          setShowMap(false);
          submit();
        }}
      />
    </InnerPage>
  );
}
