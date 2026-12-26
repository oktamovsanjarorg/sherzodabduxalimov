import { ANNOUNCE_MODE_LABELS, ANNOUNCE_ROLE_LABELS, announceAudience, type AnnounceAudience } from "./announce-types";
import { STUDENT_TAG_LABELS } from "./student-tags";

/** Birinchi ochilganda: hamma qabul qilingan oʻquvchi va ota-ona */
export const ANNOUNCE_EVERYONE: AnnounceAudience = {
  roles: ["STUDENT", "PARENT"],
  groupIds: [],
  modes: [],
  tags: [],
  onlyAccepted: true,
  userIds: [],
};

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** «Kimga» qatori: «Hammaga», «Ota-onalar», «Du-Chor-Ju 9:00, qarzdorlar · Oʻquvchilar», «3 kishi» */
export function announceTargetLabel(a: AnnounceAudience, groupName: (id: string) => string | undefined): string {
  const people = a.userIds.length ? `${a.userIds.length} kishi` : "";
  const both = a.roles.includes("STUDENT") && a.roles.includes("PARENT");
  const family = both ? "" : a.roles.includes("STUDENT") ? ANNOUNCE_ROLE_LABELS.STUDENT : a.roles.includes("PARENT") ? ANNOUNCE_ROLE_LABELS.PARENT : null;
  const staff = a.roles.includes("ASSISTANT") ? ANNOUNCE_ROLE_LABELS.ASSISTANT : "";
  if (family === null) return [staff, people].filter(Boolean).join(" + ") || "Hech kim tanlanmagan";
  const groups = a.groupIds.map((id) => groupName(id) ?? "Guruh");
  const picked = [
    ...(groups.length > 2 ? [`${groups.length} ta guruh`] : groups),
    ...a.modes.map((m) => ANNOUNCE_MODE_LABELS[m]),
    ...a.tags.map((t) => STUDENT_TAG_LABELS[t]),
  ]
    .map((s, i) => (i ? lower(s) : s))
    .join(", ");
  const main = [picked, family].filter(Boolean).join(" · ") || "Hammaga";
  return [main, staff && lower(staff), people].filter(Boolean).join(" + ");
}

/**
 * Oxirgi tanlov (qurilmada saqlangan matndan). Yoʻq boʻlib ketgan guruh va koʻrsatib boʻlmaydigan belgi tashlanadi.
 * Guruhlar, belgilar yoki odamlar butunlay yoʻqolsa null: qolgan yarmi ustoz tanlamagan (kattaroq) doira boʻlib qolardi.
 */
export function restoreAnnounceTarget(raw: string | null, allowed: { groupIds: readonly string[]; debtors: boolean }): AnnounceAudience | null {
  if (!raw) return null;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const saved = announceAudience.safeParse(json);
  if (!saved.success) return null;
  const a = saved.data;
  const groupIds = a.groupIds.filter((id) => allowed.groupIds.includes(id));
  const tags = a.tags.filter((t) => t !== "DEBTOR" || allowed.debtors);
  if ((a.groupIds.length && !groupIds.length) || (a.tags.length && !tags.length)) return null;
  return { ...a, groupIds, tags };
}
