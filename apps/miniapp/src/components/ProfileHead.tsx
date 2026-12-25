import type { Me } from "@onatili/shared";

/** «Malika Allayarova» -> «MA» */
const initials = (first: string, last: string | null) => [first, last ?? ""].map((s) => [...s.trim()][0]?.toUpperCase() ?? "").join("");

/** Profil tepasi (oʻquvchi va ota-ona): rasm yoki ism harflari, ism-familiya va bir qator izoh */
export function ProfileHead({ user, sub, photoUrl }: { user: Pick<Me, "firstName" | "lastName">; sub: string; photoUrl?: string | null }) {
  return (
    <header className="flex items-center gap-3 px-1 py-1.5">
      {photoUrl ? (
        <img src={photoUrl} alt="" className="size-14 flex-none rounded-full object-cover" />
      ) : (
        <span aria-hidden="true" className="grid size-14 flex-none place-items-center rounded-full bg-ds-soft text-[21px] font-[650] text-ds-brand-ink">
          {initials(user.firstName, user.lastName)}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="break-words font-ds-serif text-[23px] font-semibold leading-[1.14] tracking-[-0.01em]">
          {user.firstName} {user.lastName ?? ""}
        </h1>
        <p className="break-words text-ds-sm text-ds-ink2">{sub}</p>
      </div>
    </header>
  );
}
