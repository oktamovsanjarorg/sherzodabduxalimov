import { ANNOUNCE_EVERYONE, announceTargetLabel, restoreAnnounceTarget, type AnnounceAudience } from "@onatili/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api, errMsg } from "../../lib/api";
import { announceApi } from "../../lib/announce-api";
import { useKept } from "../../lib/kept";
import { can, loadSession } from "../../lib/session";

interface Saved {
  audience: AnnounceAudience;
  /** Qoʻlda tanlanganlarning ismi: qidiruvda topilganda maʼlum boʻladi */
  names: Record<string, string>;
}
const key = () => `onatili-announce-to:${loadSession()?.user.id ?? ""}`;

/** Oxirgi «Kimga» tanlovi shu qurilmada eslab qolinadi */
function readSaved(groupIds: string[]): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(key()) ?? "null") as { audience?: unknown; names?: Record<string, string> } | null;
    const audience = raw && restoreAnnounceTarget(JSON.stringify(raw.audience), { groupIds, debtors: can("PAYMENTS") });
    return audience ? { audience, names: raw.names ?? {} } : { audience: ANNOUNCE_EVERYONE, names: {} };
  } catch {
    return { audience: ANNOUNCE_EVERYONE, names: {} };
  }
}
function save(v: Saved) {
  try {
    localStorage.setItem(key(), JSON.stringify(v));
  } catch {
    // Xotira yopiq: tanlov faqat shu ochilishda
  }
}

/** Kimga yuboriladi va hozir nechta kishiga yetadi */
export function useTarget() {
  const groupsQ = useQuery({ queryKey: ["groups"], queryFn: api.groups, staleTime: 60_000 });
  const groups = (groupsQ.data ?? []).filter((g) => g.isActive);
  const [own, setOwn] = useState<Saved | null>(null);
  /** Qoralama tahrirlanayotganda uning oʻz tanlovi: eslab qolinadiganiga tegmaydi */
  const [borrowed, setBorrowed] = useKept<Saved | null>("announce-borrowed", null);
  // Guruhlar kelguncha saqlangan tanlov tekshirilmaydi: yoʻq guruh «hammaga» boʻlib ketmasin
  const ready = !groupsQ.isPending;
  const current = borrowed ?? own ?? (ready ? readSaved(groups.map((g) => g.id)) : { audience: ANNOUNCE_EVERYONE, names: {} });
  const { audience } = current;
  const empty = !audience.roles.length && !audience.userIds.length;
  const reach = useQuery({
    queryKey: ["announce-preview", audience],
    queryFn: () => announceApi.preview(audience),
    enabled: (ready || !!borrowed) && !empty,
    placeholderData: keepPreviousData,
  });
  const preview = empty || reach.isPlaceholderData ? undefined : reach.data;
  const change = (next: Partial<Saved>) => {
    const v = { ...current, ...next };
    if (borrowed) return setBorrowed(() => v);
    setOwn(v);
    save(v);
  };
  const who = announceTargetLabel(audience, (id) => groups.find((g) => g.id === id)?.name);
  return {
    /** Saqlangan tanlov oʻqildimi: guruhlar kelguncha yuborib boʻlmaydi */
    ready: ready || !!borrowed,
    groups,
    audience,
    names: current.names,
    change,
    /** Qoralama ochilganda uning tanlovi, yopilganda (null) yana ustozniki */
    borrow: (a: AnnounceAudience | null) => setBorrowed(() => a && { audience: a, names: current.names }),
    empty,
    preview,
    count: empty ? 0 : preview?.reachable,
    error: reach.isError ? errMsg(reach.error) : null,
    who,
  };
}
export type Target = ReturnType<typeof useTarget>;
