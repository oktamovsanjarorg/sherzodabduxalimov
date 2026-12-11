import { BookOpen, Home, MessageCircle, User, type LucideIcon } from "lucide-react";
import { NavLink } from "react-router-dom";
import { haptic } from "../lib/telegram";

export interface NavTab {
  to: string;
  label: string;
  Icon: LucideIcon;
  end?: boolean;
}

// Eskiz bo'yicha: 3 ta tab, o'rtada "Asosiy"
export const STUDENT_TABS: NavTab[] = [
  { to: "/lessons", label: "Darslar", Icon: BookOpen },
  { to: "/", label: "Asosiy", Icon: Home, end: true },
  { to: "/profile", label: "Profil", Icon: User },
];
export const PARENT_TABS: NavTab[] = [
  { to: "/chat", label: "Ustozga yozish", Icon: MessageCircle },
  { to: "/", label: "Farzandim", Icon: Home, end: true },
  { to: "/profile", label: "Profil", Icon: User },
];

export function BottomNav({ tabs }: { tabs: NavTab[] }) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-20 border-t border-hint/15 bg-section/95 backdrop-blur"
      style={{ paddingBottom: "max(var(--tg-safe-area-inset-bottom, 0px), env(safe-area-inset-bottom, 0px))" }}
    >
      <ul className="mx-auto grid max-w-md grid-cols-3">
        {tabs.map(({ to, label, Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              onClick={haptic}
              className={({ isActive }) =>
                `flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-bold tracking-wide transition ${isActive ? "text-brand" : "text-hint"}`
              }
            >
              {({ isActive }) => (
                <>
                  <span className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${isActive ? "bg-brand-soft" : ""}`}>
                    <Icon size={22} strokeWidth={isActive ? 2.25 : 1.75} />
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
