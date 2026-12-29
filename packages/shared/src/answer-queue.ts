/** Saqlash natijasi: ok — yozildi; closed — test yakunlangan; rejected — server bu javobni qabul qilmaydi (qayta urinish befoyda); offline — yetib bormadi */
export type SaveResult = "ok" | "closed" | "rejected" | "offline";

/**
 * Javoblarni serverga yetkazish. Har savol uchun so'rovlar navbat bilan ketadi (tez almashtirilsa oxirgi tanlov qoladi),
 * yetib bormagani esa esda turadi va yakunlashdan oldin yoki internet qaytganda qayta yuboriladi.
 */
export function createAnswerQueue<A>(save: (questionId: string, answer: A) => Promise<SaveResult>, onChange: (unsaved: number) => void) {
  const unsaved = new Map<string, A>();
  const running = new Map<string, Promise<void>>();

  const send = async (qid: string) => {
    const answer = unsaved.get(qid);
    if (answer === undefined) return; // oldingi so'rov eng oxirgi javobni yuborib bo'lgan
    const result = await save(qid, answer);
    if (result === "closed") unsaved.clear();
    else if (result !== "offline" && unsaved.get(qid) === answer) unsaved.delete(qid);
    onChange(result === "offline" ? unsaved.size : [...unsaved.keys()].filter((id) => !running.has(id)).length);
  };

  const enqueue = (qid: string) => {
    const next = (running.get(qid) ?? Promise.resolve()).then(() => send(qid));
    running.set(qid, next);
    return next.finally(() => running.get(qid) === next && running.delete(qid));
  };

  return {
    push(qid: string, answer: A) {
      unsaved.set(qid, answer);
      return enqueue(qid);
    },
    /** Hammasi yetib borguncha kutadi, yetmaganini bir marta qayta yuboradi. false: hali saqlanmagan javob bor */
    async flush() {
      await Promise.all(running.values());
      if (unsaved.size) await Promise.all([...unsaved.keys()].map(enqueue));
      return unsaved.size === 0;
    },
  };
}
