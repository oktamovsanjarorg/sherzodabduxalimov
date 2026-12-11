import { ROLE_LABELS, type RoleName } from "@onatili/shared";
import { ChevronRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { haptic } from "../lib/telegram";
import type { HelloUser } from "./HelloHeader";

/** Profil tepasi (o'quvchi va ota-ona): katta rasm, ism, rol; pastida ixtiyoriy belgi */
export function ProfileCard({ user, role, children }: { user: HelloUser & { username?: string | null }; role: RoleName; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-1 py-6 text-center">
      {user.photoUrl ? (
        <img src={user.photoUrl} alt="" className="h-16 w-16 rounded-full object-cover" />
      ) : (
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand text-2xl font-bold text-white">{user.firstName[0]}</span>
      )}
      <h1 className="mt-2 text-2xl leading-none">
        {user.firstName} {user.lastName ?? ""}
      </h1>
      <p className="text-sm text-hint">
        {user.username ? `@${user.username} · ` : ""}
        {ROLE_LABELS[role]}
      </p>
      {children}
    </div>
  );
}

export interface MenuItem {
  key: string;
  Icon: LucideIcon;
  label: string;
  hint: string;
  onClick: () => void;
}

/** Profildagi bo'limlar ro'yxati */
export function MenuList({ items }: { items: MenuItem[] }) {
  return (
    <ul className="card divide-y divide-hint/15 p-0">
      {items.map(({ key, Icon, label, hint, onClick }) => (
        <li key={key}>
          <button
            className="tap flex min-h-[60px] w-full items-center gap-3 px-4 py-2 text-left"
            onClick={() => {
              haptic();
              onClick();
            }}
          >
            <Icon size={20} className="shrink-0 text-brand" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{label}</span>
              <span className="block truncate text-xs text-hint">{hint}</span>
            </span>
            <ChevronRight size={18} className="text-hint" />
          </button>
        </li>
      ))}
    </ul>
  );
}
