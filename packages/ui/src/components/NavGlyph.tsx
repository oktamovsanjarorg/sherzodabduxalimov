import type { ReactNode } from "react";

/**
 * Pastki menyu belgilari. Tanlanganda ichi toʻldiriladi (`group-aria-[current]`): `INNER` — toʻldirilganda ham koʻrinib
 * turadigan ichki chiziq (karta rangida), `OPEN` — hech qachon toʻldirilmaydigan ochiq chiziq.
 */
const INNER = "fill-none group-aria-[current=page]:stroke-ds-paper";
const OPEN = "fill-none";

const GLYPHS = {
  home: (
    <>
      <path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z" />
      <path className={INNER} d="M9.5 20v-6h5v6" />
    </>
  ),
  attendance: (
    <>
      <rect x="4" y="4.5" width="16" height="16" rx="3" />
      <path className={INNER} d="m8.3 12.8 2.7 2.7 4.9-5.3" />
    </>
  ),
  pen: (
    <>
      <path d="M4 20l.9-4.2L15.7 5a2.3 2.3 0 0 1 3.3 3.3L8.2 19.1z" />
      <path className={OPEN} d="M13.5 20.5H20" />
    </>
  ),
  wallet: (
    <>
      <rect x="3" y="5.5" width="18" height="13.5" rx="2.8" />
      <path className={INNER} d="M3 10h18" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.8 19.5a6.2 6.2 0 0 1 12.4 0z" />
      <path className={OPEN} d="M15.5 4.9a3.5 3.5 0 0 1 0 6.2M18 14.2a6.2 6.2 0 0 1 3.2 5.3" />
    </>
  ),
  chart: (
    <>
      <rect x="3.5" y="11.5" width="4.2" height="8.5" rx="1.2" />
      <rect x="9.9" y="4.5" width="4.2" height="15.5" rx="1.2" />
      <rect x="16.3" y="8.5" width="4.2" height="11.5" rx="1.2" />
    </>
  ),
  book: (
    <>
      <path d="M12 6.5C10 5 7 4.5 3.5 4.5v13.5c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2V4.5C17 4.5 14 5 12 6.5z" />
      <path className={INNER} d="M12 6.5V20" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.8" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0z" />
    </>
  ),
  message: (
    <>
      <path d="M5.5 4.5h13A2.5 2.5 0 0 1 21 7v7.5a2.5 2.5 0 0 1-2.5 2.5H12l-4.5 3.5V17h-2A2.5 2.5 0 0 1 3 14.5V7a2.5 2.5 0 0 1 2.5-2.5z" />
      <path className={INNER} d="M8 9h8M8 12.7h5" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type NavIcon = keyof typeof GLYPHS;

export function NavGlyph({ name }: { name: NavIcon }) {
  return (
    <svg
      width="25"
      height="25"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="fill-none group-aria-[current=page]:fill-current"
    >
      {GLYPHS[name]}
    </svg>
  );
}
