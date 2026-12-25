import { formatScore, PAY_STATE_LABELS, placeLabel, type StudentDetail } from "@onatili/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { api } from "../../lib/api";
import { fmtDate } from "../../lib/format";
import { StudentQrButton } from "../invite/StudentInvite";
import { StudentAdvisor } from "../StudentAdvisor";
import { StudentInfoCard } from "./Info";
import { CopyField, Section } from "./shared";

export type StudentTab = "overview" | "results" | "attendance" | "billing" | "parents" | "activity" | "settings";
type Tone = "good" | "warn" | "bad" | "none";
const TONE: Record<Tone, string> = { good: "text-emerald-700", warn: "text-amber-700", bad: "text-red-600", none: "text-ink-4" };

/** Umumiy: bir qarashda holat (har kartochka o'z bo'limini ochadi) va yo'nalish/tavsiyalar */
export function StudentOverview({ s, open }: { s: StudentDetail; open: (t: StudentTab) => void }) {
  return (
    <div className="space-y-4">
      {!s.telegramLinked && <ConnectCard s={s} />}
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {tiles(s).map((t) => (
          <button key={t.label} className="card p-3 text-left transition hover:border-brand" onClick={() => open(t.tab)}>
            <p className="flex items-center justify-between text-xs font-bold text-ink-3">
              {t.label} <ChevronRight size={14} className="text-ink-4" />
            </p>
            <p className={`mt-1 text-xl font-bold tabular-nums ${TONE[t.tone]}`}>{t.value}</p>
            <p className="truncate text-[11px] text-ink-3" title={t.hint}>
              {t.hint}
            </p>
          </button>
        ))}
      </div>
      <StudentInfoCard s={s} />
      <Section title="Yoʻnalish va tavsiyalar" hint="Kuchli va zaif tomonlari natijalaridan hisoblanadi">
        <StudentAdvisor id={s.studentId} />
      </Section>
    </div>
  );
}

function tiles(s: StudentDetail): { label: string; value: string; hint: string; tone: Tone; tab: StudentTab }[] {
  const a = s.attendance30;
  const ext = s.externalResults[0];
  const avg = s.stats.averagePercent;
  const out: ReturnType<typeof tiles> = [
    a.total
      ? {
          label: "Davomat (30 kun)",
          value: `${Math.round((a.present / a.total) * 100)}%`,
          hint: a.absent ? `${a.absent} marta kelmagan` : "Hammasiga kelgan",
          tone: a.absent >= 3 ? "bad" : a.absent ? "warn" : "good",
          tab: "attendance",
        }
      : { label: "Davomat (30 kun)", value: "—", hint: "Belgilanmagan", tone: "none", tab: "attendance" },
    ext
      ? {
          label: "Oxirgi mock",
          value: ext.scaledScore != null ? `${formatScore(ext.scaledScore)} ball` : `${formatScore(ext.percent)}%`,
          hint: `${ext.grade ? `${ext.grade} · ` : ""}${ext.title}`,
          tone: ext.percent >= 60 ? "good" : ext.percent >= 40 ? "warn" : "bad",
          tab: "results",
        }
      : {
          label: "Ilovadagi testlar",
          value: avg != null ? `${avg}%` : "—",
          hint: `${s.stats.testsTaken} ta test, ${s.stats.lessonsCompleted} ta dars`,
          tone: avg == null ? "none" : avg >= 70 ? "good" : avg >= 50 ? "warn" : "bad",
          tab: "results",
        },
  ];
  if (s.billing) out.push(billingTile(s));
  out.push(parentTile(s));
  return out;
}

/** Botga ulangani (xabar boradi) va faqat raqami borligi (qo'ng'iroq) — ikki xil holat */
function parentTile(s: StudentDetail): ReturnType<typeof tiles>[number] {
  const p = s.parents;
  const base = { label: "Ota-ona", tab: "parents" as const };
  if (p.pending) return { ...base, value: p.approved ? `${p.approved} ta` : "Soʻrov bor", hint: `${p.pending} ta tasdiq kutmoqda`, tone: "warn" };
  if (p.approved) return { ...base, value: `${p.approved} ta`, hint: "Xabarlar boradi", tone: "good" };
  if (p.contacts) return { ...base, value: "Raqami bor", hint: "Botga ulanmagan", tone: "warn" };
  return { ...base, value: "Yoʻq", hint: "Raqam yoki havola kerak", tone: "bad" };
}

const PAY_TONES = { FREE: "good", PAID: "good", NEW: "none", DUE: "warn", DEBTOR: "bad", NO_START: "warn" } as const;

function billingTile(s: StudentDetail): ReturnType<typeof tiles>[number] {
  if (s.group) {
    if (!s.payState) return { label: "Toʻlov", value: "—", hint: "Guruh", tone: "none", tab: "billing" };
    const noStart = s.payState === "NO_START";
    return {
      label: "Toʻlov",
      value: PAY_STATE_LABELS[s.payState],
      hint: noStart ? "Boshlagan sanani kiriting" : "Bugungi holat",
      tone: PAY_TONES[s.payState],
      tab: noStart ? "settings" : "billing",
    };
  }
  const ends = s.subscriptionEndsAt;
  if (ends && new Date(ends) > new Date()) return { label: "Obuna", value: "Faol", hint: `${fmtDate(ends)} gacha`, tone: "good", tab: "billing" };
  return { label: "Obuna", value: "Yoʻq", hint: ends ? `${fmtDate(ends)} da tugagan` : "Online obuna olmagan", tone: "none", tab: "billing" };
}

function ConnectCard({ s }: { s: StudentDetail }) {
  const qc = useQueryClient();
  const reset = useMutation({
    mutationFn: () => api.resetStudentInvite(s.studentId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["student", s.studentId] }),
  });
  return (
    <div className="card border-amber-500/25 bg-amber-50 p-4">
      <p className="text-sm">
        <b>Hali botga kirmagan.</b> Shu havolani oʻquvchiga yuboring:
      </p>
      {s.inviteUrl ? (
        <div className="mt-2 space-y-2">
          <CopyField value={s.inviteUrl} />
          <StudentQrButton name={s.name} place={placeLabel(s)} url={s.inviteUrl} />
        </div>
      ) : (
        <button className="btn-secondary btn-sm mt-3" onClick={() => reset.mutate()}>
          Shaxsiy havola yaratish
        </button>
      )}
      <details className="mt-2 text-xs text-ink-2">
        <summary className="cursor-pointer font-semibold">Bu nima uchun kerak?</summary>
        <p className="mt-1">
          Havolani bossa yoki botda telefonini ulashsa ({s.phone ?? "hozir raqami kiritilmagan"}), hisobi shu yozuvga oʻzi bogʻlanadi. Davomat va toʻlovni
          hozirdan belgilayverasiz.
        </p>
      </details>
    </div>
  );
}
