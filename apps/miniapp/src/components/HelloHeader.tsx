import type { ReactNode } from "react";

export interface HelloUser {
  firstName: string;
  lastName?: string | null;
  photoUrl?: string | null;
}

/** Bosh sahifa tepasi (o'quvchi va ota-ona): rasm, salom va ism; o'ngda ixtiyoriy belgi */
export function HelloHeader({ user, children }: { user: HelloUser; children?: ReactNode }) {
  return (
    <header className="flex items-center gap-3 px-1">
      {user.photoUrl ? (
        <img src={user.photoUrl} alt="" className="h-11 w-11 rounded-full object-cover ring-1 ring-hint/20" />
      ) : (
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand font-display text-lg text-white">{user.firstName[0]}</span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-hint">Xush kelibsiz</p>
        <h1 className="truncate text-[1.65rem] leading-none">{user.firstName}</h1>
      </div>
      {children}
    </header>
  );
}
