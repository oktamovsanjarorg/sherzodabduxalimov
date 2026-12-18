import { useQuery } from "@tanstack/react-query";
import { ChevronRight, ClipboardCheck, FileText, ListChecks, PlayCircle } from "lucide-react";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { HelloHeader } from "../components/HelloHeader";
import { TrialBanner } from "../components/TrialBanner";
import { Badge, QuickAction, SectionTitle } from "../components/ui";
import { api } from "../lib/api";
import { R } from "../lib/routes";
import { haptic } from "../lib/telegram";
import { useAuth } from "../store/auth";

export function HomePage() {
  const user = useAuth((s) => s.user)!;
  const token = useAuth((s) => s.token);
  const setSession = useAuth((s) => s.setSession);
  const navigate = useNavigate();
  // Tasdiq yoki rad etish ilova ochiq turganda ham ko'rinsin
  const me = useQuery({ queryKey: ["me"], queryFn: api.me, staleTime: 0, refetchOnMount: "always", refetchInterval: 30_000 });
  useEffect(() => {
    if (me.data && token) setSession(token, me.data);
  }, [me.data, token, setSession]);
  const stats = useQuery({ queryKey: ["stats"], queryFn: api.stats });
  const sub = user.subscription;
  const s = stats.data;

  const go = (to: string) => () => {
    haptic();
    navigate(to);
  };

  return (
    <div className="mx-auto page-w">
      <HelloHeader user={user}>
        <button className="-my-2.5 py-2.5" onClick={go("/subscribe")}>
          {sub ? <Badge>Obuna faol</Badge> : user.offlineGroup ? <Badge>Offline guruh</Badge> : <Badge>Obuna olish</Badge>}
        </button>
      </HelloHeader>

      <TrialBanner user={user} />

      {/* Davom ettirish yoki boshlash kartasi */}
      {stats.isPending ? (
        <div className="skeleton mt-5 h-[92px]" />
      ) : (
        <button
          onClick={go(s?.lastLesson ? `/lesson/${s.lastLesson.id}` : R.lessons)}
          className="card tap mt-5 flex w-full items-center gap-3 border-transparent bg-brand text-left text-white"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-[#f7e7c0]">{s?.lastLesson ? "Davom ettirish" : "Boshlash"}</span>
            <span className="mt-1 block truncate font-display text-lg font-medium leading-tight">
              {s?.lastLesson ? `${s.lastLesson.topicTitle} · ${s.lastLesson.title}` : "Birinchi darsni ochish"}
            </span>
          </span>
          <ChevronRight size={22} className="shrink-0 opacity-80" />
        </button>
      )}

      <SectionTitle>Tezkor kirish</SectionTitle>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <QuickAction Icon={PlayCircle} label="Videodarslar" hint="Mavzular boʻyicha" onClick={go(R.lessons)} />
        <QuickAction Icon={ListChecks} label="Mavzu testlari" hint="Mustahkamlash" onClick={go("/tests")} />
        <QuickAction Icon={ClipboardCheck} label="Mock test" hint="Milliy sertifikat" onClick={go("/mocks")} />
        <QuickAction Icon={FileText} label="Esse yozish" hint="AI yoki ustoz tekshiradi" onClick={go(R.essays)} />
      </div>

      <SectionTitle>Mening natijam</SectionTitle>
      <div className="card grid grid-cols-3 divide-x divide-hint/15 text-center">
        <Stat value={s ? String(s.lessonsCompleted) : "…"} label="Dars" />
        <Stat value={s ? String(s.testsTaken) : "…"} label="Test" />
        <Stat value={s?.averagePercent != null ? `${s.averagePercent}%` : "—"} label="Oʻrtacha" />
      </div>
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="font-display text-2xl font-medium tabular-nums">{value}</p>
      <p className="text-xs text-hint">{label}</p>
    </div>
  );
}
