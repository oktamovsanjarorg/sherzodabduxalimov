import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { getInitData } from "./telegram";

/**
 * Oxirgi ma'lum holat (stale-while-revalidate). Kirishdan keyin sahifa oxirgi ko'rilgan ma'lumot bilan darhol
 * chiziladi, yangisi fonda keladi: Toshkentdan serverga har so'rov 130-200 ms, sekin internetda bundan ham ko'p.
 * samarqand-matematika/apps/miniapp/src/lib/query-cache.ts (T-191) bilan bir xil yondashuv.
 *
 * Qoidalar:
 * - Kesh faqat ko'rsatish uchun: kirish, ruxsat va ball qarorlari baribir serverdan (so'rov fonda ketadi).
 * - Telegram foydalanuvchisi bo'yicha alohida: bir telefonda ikki akkaunt bir-birining ma'lumotini ko'rmaydi.
 * - Versiya build'ga bog'langan (shu modul fayli nomidagi xesh): deploy'dan keyin eski shakldagi ma'lumot
 *   o'qilmaydi (eski shakl oq ekran berishi mumkin).
 * - Faqat ro'yxatdagi kalitlar: test urinishlari, esse sahifalari, suhbat va to'lov keshlanmaydi.
 * - Xodim (ustoz, yordamchi) keshlanmaydi: u o'quvchi va ota-ona ko'rinishlari orasida almashadi.
 */
const CACHED = new Set(["me", "today", "stats", "courses", "essays", "mocks", "children", "child", "my-parents", "my-attendance"]);
const PREFIX = "onatili-q:";
/** lib/staffView.ts: shu qurilmada xodim kirgan */
const STAFF_KEY = "onatili-staff-admin";
const MAX_AGE_MS = 7 * 24 * 3600_000;
const MAX_BYTES = 400_000;
const SAVE_DELAY_MS = 1000;

interface Saved {
  build: string;
  savedAt: number;
  entries: { key: QueryKey; data: unknown; updatedAt: number }[];
}

const build = new URL(import.meta.url).pathname;

/** initData'dagi Telegram ID (imzosini server tekshiradi, bu yerda faqat kesh nomi uchun) */
function storageKey(): string | null {
  try {
    if (localStorage.getItem(STAFF_KEY)) return null;
    const user = new URLSearchParams(getInitData() ?? "").get("user");
    const id = user ? (JSON.parse(user) as { id?: unknown }).id : undefined;
    return typeof id === "number" ? `${PREFIX}${id}` : null;
  } catch {
    return null;
  }
}

function read(key: string): Saved | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null") as Saved | null;
    if (!saved || saved.build !== build || Date.now() - saved.savedAt > MAX_AGE_MS) return null;
    return saved;
  } catch {
    return null;
  }
}

function write(qc: QueryClient, key: string): void {
  const entries = qc
    .getQueryCache()
    .getAll()
    .filter((q) => q.state.status === "success" && CACHED.has(String(q.queryKey[0])))
    .map((q) => ({ key: q.queryKey, data: q.state.data, updatedAt: q.state.dataUpdatedAt }));
  const text = JSON.stringify({ build, savedAt: Date.now(), entries } satisfies Saved);
  try {
    // Boshqa akkauntlar va eski versiyalar joy egallamasin
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX) && k !== key) localStorage.removeItem(k);
    if (text.length <= MAX_BYTES) localStorage.setItem(key, text);
    else localStorage.removeItem(key);
  } catch {
    // Xotira to'la yoki yopiq: kesh ixtiyoriy
  }
}

/** Keshdagi ma'lumotni QueryClient'ga yozadi va keyingi o'zgarishlarni saqlab boradi */
export function persistQueries(qc: QueryClient): void {
  const key = storageKey();
  if (!key) return;
  for (const e of read(key)?.entries ?? []) qc.setQueryData(e.key, e.data, { updatedAt: e.updatedAt });
  let timer: ReturnType<typeof setTimeout> | undefined;
  qc.getQueryCache().subscribe((event) => {
    if (event.type !== "updated" || !CACHED.has(String(event.query.queryKey[0]))) return;
    clearTimeout(timer);
    timer = setTimeout(() => write(qc, key), SAVE_DELAY_MS);
  });
}
