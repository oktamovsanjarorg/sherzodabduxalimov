import { NAME_MATCH_THRESHOLD, nameTokens, tokensMatchScore, type ExternalRowInput } from "@onatili/shared";

export type StudentMatch = { studentId: string; name: string; how: "username" | "name" };
interface Person {
  id: string;
  name: string;
  username: string | null;
  /** Ismi bir xillar orasida ustunlik: 2 — guruhda o'qiydi, 1 — avval sinov natijasi bo'lgan, 0 — qolganlar (ko'pincha o'sha odamning ikkinchi hisobi) */
  weight: number;
}

/**
 * Fayl qatorlarini o'quvchilarga bog'lash: avval username, keyin ism. Taxmin qilinmaydi, ustoz qo'lda tanlaydi:
 * - ikki o'quvchi bir xil darajada mos (adashlar) va ustunligi ham teng;
 * - ikki qator bitta o'quvchiga bir xil darajada mos. Biri aniqroq bo'lsa, faqat o'sha bog'lanadi.
 * taken: qo'lda bog'langan o'quvchilar, boshqa qatorga berilmaydi.
 */
export function matchRows(rows: Pick<ExternalRowInput, "key" | "name" | "username">[], people: Person[], taken = new Set<string>()): Map<string, StudentMatch> {
  const byUsername = new Map(people.flatMap((p) => (p.username ? [[p.username.toLowerCase(), p] as const] : [])));
  const tokens = people.map((p) => nameTokens(p.name));
  const claims = new Map<string, { key: string; score: number; match: StudentMatch }[]>();
  for (const r of rows) {
    const best = byUsernameOrName(r, byUsername, people, tokens);
    if (!best || taken.has(best.match.studentId)) continue;
    const id = best.match.studentId;
    claims.set(id, [...(claims.get(id) ?? []), { key: r.key, ...best }]);
  }
  const out = new Map<string, StudentMatch>();
  for (const list of claims.values()) {
    const [first, second] = list.sort((a, b) => b.score - a.score);
    if (first && first.score !== second?.score) out.set(first.key, first.match);
  }
  return out;
}

function byUsernameOrName(r: Pick<ExternalRowInput, "name" | "username">, byUsername: Map<string, Person>, people: Person[], tokens: string[][]) {
  const u = r.username ? byUsername.get(r.username.toLowerCase()) : undefined;
  if (u) return { score: 2, match: { studentId: u.id, name: u.name, how: "username" as const } };
  const mine = nameTokens(r.name);
  let best: { p: Person; score: number; tie: boolean } | null = null;
  people.forEach((p, i) => {
    const score = tokensMatchScore(mine, tokens[i] ?? []);
    if (score < NAME_MATCH_THRESHOLD) return;
    const diff = best ? score - best.score || p.weight - best.p.weight : 1;
    if (diff > 0) best = { p, score, tie: false };
    else if (diff === 0 && best) best.tie = true;
  });
  const b = best as { p: Person; score: number; tie: boolean } | null;
  return b && !b.tie ? { score: b.score, match: { studentId: b.p.id, name: b.p.name, how: "name" as const } } : null;
}
