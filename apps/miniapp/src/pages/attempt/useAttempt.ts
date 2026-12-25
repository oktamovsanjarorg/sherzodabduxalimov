import type { AttemptResult, AttemptState } from "@onatili/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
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

  // Har bir savol uchun oxirgi saqlash so'rovi: yakunlashdan oldin hammasi kutib olinadi
  const pending = useRef(new Map<string, Promise<unknown>>());
  const textTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const onClosed = useCallback(() => qc.invalidateQueries({ queryKey: ["attempt", state.id] }), [qc, state.id]);

  const persist = useCallback(
    (qid: string, a: Answer) => {
      const p = api
        .saveAnswer(state.id, qid, a)
        .then(() => setSaveError(null))
        .catch((e) => {
          if (e instanceof ApiError && e.code === "ATTEMPT_CLOSED") onClosed();
          else setSaveError("Javob saqlanmadi. Internetni tekshiring.");
        });
      pending.current.set(qid, p);
      return p;
    },
    [state.id, onClosed],
  );

  const flush = useCallback(async () => {
    for (const [qid, t] of textTimers.current) {
      clearTimeout(t);
      textTimers.current.delete(qid);
      const a = answersRef.current[qid];
      if (a) persist(qid, a);
    }
    await Promise.all(pending.current.values());
  }, [persist]);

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
        await flush();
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

  const q = qs[index];

  function choose(optionId: string) {
    haptic();
    const prev = answers[q.id]?.optionIds ?? [];
    const optionIds = q.type === "MULTIPLE" ? (prev.includes(optionId) ? prev.filter((x) => x !== optionId) : [...prev, optionId]) : [optionId];
    const next = { optionIds, textAnswer: null };
    setAnswers((s) => ({ ...s, [q.id]: next }));
    persist(q.id, next);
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
          persist(q.id, next);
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
