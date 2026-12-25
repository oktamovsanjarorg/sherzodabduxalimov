import { BottomDock, type NavItem, useKeyboardFlag } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { R } from "../lib/routes";
import { TabContext } from "../lib/tab";
import { haptic } from "../lib/telegram";
import { SafeTopBar } from "./AppLayout";

type TabKey = "today" | "essays" | "results" | "practice" | "profile";

const PATHS: Record<TabKey, string> = { today: R.today, essays: R.essays, results: R.results, practice: R.practice, profile: R.profile };

/** Manzil qaysi tabga tegishli: `/natijalar/davomat` ham "Natijalar" */
function activeTab(pathname: string): TabKey {
  const hit = (Object.keys(PATHS) as TabKey[]).find((k) => k !== "today" && (pathname === PATHS[k] || pathname.startsWith(`${PATHS[k]}/`)));
  return hit ?? "today";
}

/**
 * Oʻquvchi ilovasining karkasi: sahifa va pastki menyu (Bugun, Esse, Natijalar, Profil).
 * "Mashq" faqat nashr qilingan dars yoki test boʻlsa chiqadi (GET /me/today, hasLessons): boʻsh tab koʻrsatilmaydi.
 */
export function StudentShell() {
  const navigate = useNavigate();
  useKeyboardFlag();
  const active = activeTab(useLocation().pathname);
  // "Bugun" sahifasi bilan bitta soʻrov (kalit bir xil)
  const today = useQuery({ queryKey: ["today"], queryFn: api.today });
  const main = today.data?.main;
  // Ustoz bahosi kelgan: "Esse" tabida belgi. AI taxmini yangi natija emas (API shunday qaytaradi)
  const newEssay = main?.kind === "NEW_RESULT" && main.result.kind === "ESSAY" ? 1 : 0;
  const showPractice = today.data?.hasLessons || active === "practice";

  const items: NavItem<TabKey>[] = [
    { key: "today", label: "Bugun", icon: "home" },
    { key: "essays", label: "Esse", icon: "pen", badge: active === "essays" ? 0 : newEssay },
    { key: "results", label: "Natijalar", icon: "chart" },
    ...(showPractice ? [{ key: "practice" as const, label: "Mashq", icon: "book" as const }] : []),
    { key: "profile", label: "Profil", icon: "user" },
  ];

  return (
    <TabContext.Provider value={true}>
      <div className="flex min-h-full flex-col">
        <SafeTopBar />
        <div className="flex-1 pb-[calc(var(--tabbar-h)+12px)] pt-safe-top">
          <Outlet />
        </div>
        <BottomDock
          items={items}
          active={active}
          onChange={(key) => {
            haptic();
            navigate(PATHS[key]);
          }}
        />
      </div>
    </TabContext.Provider>
  );
}
