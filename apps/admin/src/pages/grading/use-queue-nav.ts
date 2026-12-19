import type { GradingQueue, GradingSource } from "@onatili/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { gradingApi, type GradeKind } from "../../lib/grading-api";

type Counted = Exclude<GradingSource, { kind: "MOCK" }>;
const KIND_OF: Record<GradingSource["kind"], GradeKind> = { TEST: "test", GROUP_ESSAY: "essay", SENT: "essay", MOCK: "mock" };
const ids = (s: GradingSource): string[] => s.ids;
const sameSource = (a: GradingSource, b: GradingSource) => a.kind === b.kind && (!("id" in a) || !("id" in b) || a.id === b.id);

function findSource(q: GradingQueue | undefined, kind: GradeKind, id: string): GradingSource | null {
  return q?.sources.find((s) => KIND_OF[s.kind] === kind && ids(s).includes(id)) ?? null;
}

export interface NavTarget {
  kind: GradeKind;
  id: string;
}

/**
 * «Saqlash va keyingisi»: navbatdagi keyingi ish. Avval shu manbadan (shu guruh, shu sinov), tugasa eng eski ish.
 * Manba ish ochilganda eslab qolinadi: saqlagach u navbatdan chiqadi, lekin keyingisi shu manbadan olinadi.
 */
export function useQueueNav(kind: GradeKind, id: string) {
  const qc = useQueryClient();
  const queue = useQuery({ queryKey: ["grading-queue"], queryFn: gradingApi.queue, staleTime: 15_000 });
  const src = useRef<GradingSource | null>(null);
  src.current ??= findSource(queue.data, kind, id);
  const s = src.current as Counted | null;
  const position = s && "done" in s && ids(s).includes(id) ? { n: s.done + 1, of: s.done + s.waiting } : null;

  /** `skip`: oʻtkazib yuborilgan va hozirgi ish; ular qayta chiqmaydi */
  const next = async (skip: string[]): Promise<NavTarget | null> => {
    const fresh = await qc.fetchQuery({ queryKey: ["grading-queue"], queryFn: gradingApi.queue, staleTime: 0 });
    const left = (x: GradingSource) => ids(x).find((i) => !skip.includes(i));
    const same = src.current ? fresh.sources.find((x) => sameSource(x, src.current as GradingSource)) : undefined;
    for (const x of same ? [same, ...fresh.sources] : fresh.sources) {
      const i = left(x);
      if (i) return { kind: KIND_OF[x.kind], id: i };
    }
    return null;
  };
  return { position, next };
}
