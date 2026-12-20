import { BottomNav, type NavItem } from "@onatili/ui";
import { Home, MessageCircle, User } from "lucide-react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { SafeTopBar } from "../../components/AppLayout";
import { P } from "../../lib/routes";
import { TabContext } from "../../lib/tab";
import { haptic } from "../../lib/telegram";

type TabKey = "child" | "chat" | "profile";

const PATHS: Record<TabKey, string> = { child: P.child, chat: P.chat, profile: P.profile };
const icon = (Icon: typeof Home, on: boolean) => <Icon size={23} strokeWidth={on ? 2.2 : 1.8} aria-hidden="true" />;

/**
 * Ota-ona ilovasining karkasi (maket ilova-14): sahifa va pastki menyu — Farzandim, Ustozga yozish, Profil.
 * «Ustozga yozish» toʻliq ekranli yozishmani ochadi (pastki menyusiz, klaviaturaga joy qoladi).
 */
export function ParentShell() {
  const navigate = useNavigate();
  const active: TabKey = useLocation().pathname.startsWith(P.profile) ? "profile" : "child";
  const items: NavItem<TabKey>[] = [
    { key: "child", label: "Farzandim", icon: icon(Home, active === "child") },
    { key: "chat", label: "Ustozga yozish", icon: icon(MessageCircle, false) },
    { key: "profile", label: "Profil", icon: icon(User, active === "profile") },
  ];
  return (
    <TabContext.Provider value={true}>
      <div className="flex min-h-full flex-col">
        <SafeTopBar />
        <div className="flex-1 pb-[calc(theme(spacing.safe-bottom)+76px)] pt-safe-top">
          <Outlet />
        </div>
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-ds-line bg-ds-paper pb-[var(--tg-safe-area-inset-bottom,0px)]">
          <div className="mx-auto max-w-xl [&>nav]:border-t-0">
            <BottomNav
              items={items}
              active={active}
              onChange={(key) => {
                haptic();
                navigate(PATHS[key]);
              }}
            />
          </div>
        </div>
      </div>
    </TabContext.Provider>
  );
}
