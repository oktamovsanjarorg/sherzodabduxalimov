import { describe, expect, it } from "vitest";
import { type SaveResult, createAnswerQueue } from "./answer-queue";

/** Soxta tarmoq: har so'rov yozib boriladi, natijasini test belgilaydi */
function setup() {
  const net = { result: "ok" as SaveResult };
  const saved: string[] = [];
  const unsaved: number[] = [];
  const queue = createAnswerQueue<string>(
    async (qid, a) => {
      await Promise.resolve();
      if (net.result === "ok") saved.push(`${qid}=${a}`);
      return net.result;
    },
    (n) => unsaved.push(n),
  );
  return { net, saved, unsaved, queue };
}

describe("createAnswerQueue: test javoblari yo'qolmaydi", () => {
  it("internet uzilganda yozilgan javob yakunlashdan oldin qayta yuboriladi", async () => {
    const { net, saved, unsaved, queue } = setup();
    net.result = "offline";
    await queue.push("1", "A");
    expect(unsaved.at(-1)).toBe(1);
    expect(await queue.flush()).toBe(false);
    net.result = "ok";
    expect(await queue.flush()).toBe(true);
    expect(saved).toEqual(["1=A"]);
    expect(unsaved.at(-1)).toBe(0);
  });
  it("tez almashtirilsa oxirgi tanlov qoladi", async () => {
    const { saved, queue } = setup();
    void queue.push("1", "A");
    void queue.push("1", "B");
    void queue.push("2", "C");
    expect(await queue.flush()).toBe(true);
    expect(saved.filter((s) => s.startsWith("1=")).at(-1)).toBe("1=B");
    expect(saved).toContain("2=C");
  });
  it("boshqa savol saqlangani yetib bormagan javobni unuttirmaydi", async () => {
    const { net, unsaved, queue } = setup();
    net.result = "offline";
    await queue.push("1", "A");
    net.result = "ok";
    await queue.push("2", "B");
    expect(unsaved.at(-1)).toBe(1);
  });
  it("server rad etgan yoki test yopilgan bo'lsa yakunlashga to'sqinlik qilmaydi", async () => {
    for (const result of ["rejected", "closed"] as const) {
      const { net, queue } = setup();
      net.result = result;
      await queue.push("1", "A");
      expect(await queue.flush()).toBe(true);
    }
  });
});
