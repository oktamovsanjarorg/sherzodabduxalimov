/**
 * Oʻquvchi ilovasining manzillari (redesign, R-04). Tablar: Bugun, Esse, Natijalar, Darslar (shartli), Profil.
 * Manzilni qoʻlda yozmang: shu yerdan oling, shunda eski va yangi manzil bir joyda koʻrinadi.
 */
export const R = {
  today: "/",
  essays: "/esse",
  essayNew: "/esse/yangi",
  essay: (id: string) => `/esse/${id}`,
  results: "/natijalar",
  attendance: "/natijalar/davomat",
  /** Qogʻoz sinov natijasi */
  test: (id: string) => `/sinov/${id}`,
  lessons: "/darslar",
  profile: "/profil",
} as const;

/**
 * Eski manzil -> yangisi. Bot yuborgan tugmalar (`/essays/:id`, `/external/:id`) va ochiq qolgan eski ilova
 * shu manzillar bilan keladi: soʻrov qatori (`?tab=`, `?view=`) va `#` qismi saqlanadi.
 */
export const LEGACY: readonly (readonly [from: string, to: string])[] = [
  ["essays", "/esse"],
  ["essays/new", "/esse/yangi"],
  ["essays/:id", "/esse/:id"],
  ["external/:id", "/sinov/:id"],
  ["stats", "/natijalar"],
  ["my-attendance", "/natijalar/davomat"],
  ["lessons", "/darslar"],
  ["profile", "/profil"],
];
