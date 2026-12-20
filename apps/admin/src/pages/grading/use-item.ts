import type { GradeKind } from "../../lib/grading-api";
import type { ItemState } from "./item";
import { useEssayItem } from "./item-essay";
import { useMockItem } from "./item-mock";
import { useTestItem } from "./item-test";

/** Bitta ish: uch xil manba bir xil shaklga keltiriladi (baholash ekrani shu shaklni biladi) */
export function useGradeItem(kind: GradeKind, id: string): ItemState {
  const essay = useEssayItem(id, kind === "essay");
  const test = useTestItem(id, kind === "test");
  const mock = useMockItem(id, kind === "mock");
  return kind === "essay" ? essay : kind === "test" ? test : mock;
}
