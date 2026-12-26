import { formatWhen } from "./format";
import type { StudentViewCounts } from "./student-state";
import type { NewcomerRow, RosterRow } from "./students-types";

// Panel «O'quvchilar» va «Ko'rib chiqish» sahifalarining sof mantiqi (ko'rinishsiz)

/** Ro'yxatdagi belgi: faqat e'tibor kerak bo'lsa */
export type StudentFlag = "BLOCKED" | "DEBTOR" | "SUB_ENDED" | "NO_BOT" | "NO_PARENT";

export const STUDENT_FLAGS: Record<StudentFlag, { label: string; tone: "bad" | "warn" }> = {
  BLOCKED: { label: "Bloklangan", tone: "bad" },
  DEBTOR: { label: "Qarzdor", tone: "bad" },
  SUB_ENDED: { label: "Obunasi tugagan", tone: "warn" },
  NO_BOT: { label: "Botga kirmagan", tone: "warn" },
  NO_PARENT: { label: "Ota-ona yoʻq", tone: "warn" },
};

type FlagFacts = Pick<RosterRow, "blocked" | "payState" | "state" | "subscriptionEndsAt" | "telegramLinked" | "parents">;

/** Muhimi birinchi. Ko'rib chiqilmagan va tugatgan o'quvchida faqat blok: qolgani ular uchun hali (yoki endi) ish emas */
export function studentFlags(r: FlagFacts, now = Date.now()): StudentFlag[] {
  const out: StudentFlag[] = [];
  if (r.blocked) out.push("BLOCKED");
  if (r.state === "NEW" || r.state === "FINISHED") return out;
  if (r.payState === "DEBTOR") out.push("DEBTOR");
  if (r.state === "ONLINE" && r.subscriptionEndsAt && new Date(r.subscriptionEndsAt).getTime() < now) out.push("SUB_ENDED");
  if (!r.telegramLinked) out.push("NO_BOT");
  if (!r.parents.approved && !r.parents.pending && !r.parents.contacts) out.push("NO_PARENT");
  return out;
}

/** «Akmal Jo'rayev» -> «AJ»; bitta so'z bo'lsa bitta harf */
export function initials(name: string): string {
  const [a, b] = name.trim().split(/\s+/);
  return [a, b].map((w) => [...(w ?? "")][0]?.toUpperCase() ?? "").join("") || "?";
}

const collator = new Intl.Collator("uz", { sensitivity: "base", numeric: true });
export const byName = (a: { name: string }, b: { name: string }) => collator.compare(a.name, b.name);

export interface StudentViewItem {
  id: string;
  label: string;
  hint?: string;
  count: number;
}

/** «Kimlar ko'rinsin?»: bo'limlar orasida chiziq. Telefondagi oyna va kompyuterdagi chap ustun shu bitta ro'yxatdan */
export function studentViewSections(c: StudentViewCounts): StudentViewItem[][] {
  return [
    [
      { id: "all", label: "Barcha oʻquvchilar", count: c.all },
      ...c.groups.map((g) => ({ id: g.id, label: g.name, count: g.count, ...(g.isActive ? {} : { hint: "Yopilgan guruh" }) })),
    ],
    [
      { id: "online", label: "Online oʻquvchilar", hint: "Uyidan, obuna bilan oʻqiydi", count: c.online },
      { id: "none", label: "Guruhsizlar", hint: "Hali guruhga qoʻyilmagan", count: c.none },
    ],
    [
      { id: "parents", label: "Ota-onalar", count: c.parents },
      { id: "bot", label: "Bot foydalanuvchilari", hint: "Botga kirgan hamma", count: c.bot },
    ],
  ];
}

/** «Bugun 20:44 da kirdi, hali esse va test yo'q» */
export function newcomerLine(r: Pick<NewcomerRow, "createdAt" | "lastSeenAt" | "activity">, now = Date.now()): string {
  const { lessons, tests, essays } = r.activity;
  const did = [essays && `${essays} esse`, tests && `${tests} test`, lessons && `${lessons} dars`].filter(Boolean).join(", ");
  const came = `${enteredAt(r.createdAt, now)} kirdi`;
  // Kirgan kunidan keyin ham ochgan bo'lsa: eski so'rovda odam hali foydalanyaptimi, shundan bilinadi
  const again = new Date(r.lastSeenAt).getTime() - new Date(r.createdAt).getTime() > 86_400_000;
  const seen = again ? `oxirgi marta ${enteredAt(r.lastSeenAt, now).toLowerCase()} ochdi` : "";
  return [came, seen, did || "hali esse va test yoʻq"].filter(Boolean).join(", ");
}

/** «Bugun 20:44 da», «16-dekabr, 14:02 da», boshqa yil «16-dekabr, 2025» */
export function enteredAt(iso: string, now = Date.now()): string {
  const when = formatWhen(new Date(iso).getTime(), now);
  return /\d\d:\d\d$/.test(when) ? `${when} da` : when;
}
