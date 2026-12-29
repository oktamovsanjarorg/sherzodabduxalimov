import { type AttemptResult, type AttemptState, type SaveResult, createAnswerQueue } from "@onatili/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, api } from "../../lib/api";
import { confirmDialog, haptic, hapticResult } from "../../lib/telegram";

export type Answer = { optionIds: string[]; textAnswer: string | null };
export type Answers = Record<string, Answer>;

export function isAnswered(a: Answer | undefined) {
  return Boolean(a && (a.optionIds.length > 0 || a.textAnswer?.trim()));
}

/** Test ishlash mantigʻi: javoblar, ularni saqlash, savoldan savolga oʻtish va yakunlash */
export function useAttempt(state: AttemptState) {
  const qc = useQueryClient();
  const qs = state.questions;

  const [answers, setAnswers] = useState<Answers>(() =>
    Object.fromEntries(state.answers.map((a) => [a.questionId, { optionIds: a.optionIds, textAnswer: a.textAnswer }])),
  );
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      qs.findIndex((q) => !state.answers.some((a) => a.questionId === q.id)),
    ),
  );
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const answersRef = useRef(answers);
  answersRef.current = answers;

  const textTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const onClosed = useCallback(() => qc.invalidateQueries({ queryKey: ["attempt", state.id] }), [qc, state.id]);

  const queue = useMemo(() => {
    const save = (qid: string, a: Answer): Promise<SaveResult> =>
      api.saveAnswer(state.id, qid, a).then(
        () => "ok",
        (e: unknown) => {
          if (!(e instanceof ApiError)) return "offline";
          if (e.code === "ATTEMPT_CLOSED") return (void onClosed(), "closed");
          // Server javobni rad etdi (savol o'zgargan): qayta yuborish foydasiz, yakunlashga to'sqinlik qilmasin
          return e.status === 400 || e.status === 404 ? "rejected" : "offline";
        },
      );
    return createAnswerQueue(save, (left) => setSaveError(left ? "Javob saqlanmadi. Internetni tekshiring." : null));
  }, [state.id, onClosed]);
  const persist = queue.push;

  const flush = useCallback(async () => {
    for (const [qid, t] of textTimers.current) {
      clearTimeout(t);
      textTimers.current.delete(qid);
      const a = answersRef.current[qid];
      if (a) void persist(qid, a);
    }
    return queue.flush();
  }, [persist, queue]);

  const submit = useCallback(
    async (auto = false) => {
      if (submitting) return;
      if (!auto) {
        const left = qs.filter((q) => !isAnswered(answersRef.current[q.id])).length;
        const ok = await confirmDialog(left ? `${left} ta savolga javob berilmagan. Testni yakunlaysizmi?` : "Testni yakunlaysizmi?");
        if (!ok) return;
      }
      setSubmitting(true);
      try {
        // Vaqt tugaganda baribir yakunlanadi; o'zi bossa, javoblari yetib bormaguncha yakunlanmaydi
        if (!(await flush()) && !auto) {
          setSaveError("Baʼzi javoblar hali saqlanmadi. Internetni tekshirib, qayta bosing.");
          setSubmitting(false);
          return;
        }
        const result = await api.submit(state.id);
        hapticResult(result.percent >= 50 ? "success" : "warning");
        qc.setQueryData<AttemptResult>(["attempt", state.id], result);
        qc.invalidateQueries({ queryKey: ["courses"] });
        qc.invalidateQueries({ queryKey: ["mocks"] });
        qc.invalidateQueries({ queryKey: ["stats"] });
        qc.invalidateQueries({ queryKey: ["lesson"] });
      } catch {
        setSaveError("Yakunlab boʻlmadi. Qayta urinib koʻring.");
        setSubmitting(false);
      }
    },
    [submitting, qs, flush, state.id, qc],
  );

  // Sahifa yopilayotganda kutilayotgan matnli javoblarni yuborib qolamiz
  useEffect(() => () => void flush(), [flush]);
  // Internet qaytdi: yetib bormagan javoblar o'zi yuboriladi
  useEffect(() => {
    const again = () => void flush();
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, [flush]);

  const q = qs[index];

  function choose(optionId: string) {
    haptic();
    const prev = answers[q.id]?.optionIds ?? [];
    const optionIds = q.type === "MULTIPLE" ? (prev.includes(optionId) ? prev.filter((x) => x !== optionId) : [...prev, optionId]) : [optionId];
    const next = { optionIds, textAnswer: null };
    setAnswers((s) => ({ ...s, [q.id]: next }));
    void persist(q.id, next);
  }

  function typeText(value: string) {
    const next = { optionIds: [], textAnswer: value };
    setAnswers((s) => ({ ...s, [q.id]: next }));
    const t = textTimers.current.get(q.id);
    if (t) clearTimeout(t);
    textTimers.current.set(
      q.id,
      setTimeout(
        () => {
          textTimers.current.delete(q.id);
          void persist(q.id, next);
        },
        q.type === "ESSAY" ? 1500 : 700,
      ),
    );
  }

  const go = (i: number) => {
    haptic();
    setIndex(Math.min(qs.length - 1, Math.max(0, i)));
  };

  return { answers, index, submitting, saveError, flush, submit, choose, typeText, go };
}
