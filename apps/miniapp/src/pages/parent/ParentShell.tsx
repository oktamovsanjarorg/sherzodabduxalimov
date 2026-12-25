import { BottomDock, type NavItem, useKeyboardFlag } from "@onatili/ui";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { SafeTopBar } from "../../components/AppLayout";
import { P } from "../../lib/routes";
import { TabContext } from "../../lib/tab";
import { haptic } from "../../lib/telegram";

type TabKey = "child" | "chat" | "profile";

const PATHS: Record<TabKey, string> = { child: P.child, chat: P.chat, profile: P.profile };
/**
 * Ota-ona ilovasining karkasi (maket ilova-14): sahifa va pastki menyu — Farzandim, Ustozga yozish, Profil.
 * «Ustozga yozish» toʻliq ekranli yozishmani ochadi (pastki menyusiz, klaviaturaga joy qoladi).
 */
export function ParentShell() {
  const navigate = useNavigate();
  useKeyboardFlag();
  const active: TabKey = useLocation().pathname.startsWith(P.profile) ? "profile" : "child";
  const items: NavItem<TabKey>[] = [
    { key: "child", label: "Farzandim", icon: "home" },
    { key: "chat", label: "Ustozga yozish", icon: "message" },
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
