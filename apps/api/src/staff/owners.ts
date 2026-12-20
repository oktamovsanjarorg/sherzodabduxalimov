import { Logger } from "@nestjs/common";
import type { RoleName } from "@onatili/shared";
import type { Env } from "../config/env";

export const normUsername = (u?: string | null) => (u ?? "").trim().replace(/^@/, "").toLowerCase();

const list = (v: string) =>
  v
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

/**
 * Egalar ro'yxati (.env). Username'ni egasi o'zgartirsa, uni begona odam olishi mumkin; Telegram ID esa o'zgarmaydi.
 * OWNER_IDS yozilgan bo'lsa faqat ID huquq beradi, bo'sh bo'lsa (o'tish davri) eski OWNER_USERNAMES ishlaydi.
 */
export class Owners {
  private readonly ids: Set<string>;
  private readonly usernames: Set<string>;
  private readonly byId: boolean;

  constructor(env: Pick<Env, "OWNER_IDS" | "OWNER_USERNAMES">) {
    const raw = list(env.OWNER_IDS);
    const valid = raw.filter((id) => /^[1-9]\d{0,18}$/.test(id));
    this.ids = new Set(valid);
    this.usernames = new Set(list(env.OWNER_USERNAMES).map(normUsername).filter(Boolean));
    // Xato yozilgan ID username usulini qaytarib yoqmaydi: aks holda imlo xatosi himoyani jimgina o'chirardi
    this.byId = raw.length > 0;
    if (valid.length < raw.length) new Logger("Owners").warn(`OWNER_IDS: ${raw.length - valid.length} ta qiymat Telegram ID emas, eʼtiborga olinmadi`);
  }

  /** Kirganda TEACHER roli berilsinmi */
  grants(tg: { id: number | bigint; username?: string | null }) {
    return this.byId ? this.ids.has(String(tg.id)) : this.usernames.has(normUsername(tg.username));
  }

  /** Xodimlar ro'yxatidan o'chirib bo'lmaydigan ega. Ro'yxatdagi username faqat ustoz rolidagi odamni himoya qiladi */
  isOwner(u: { telegramId: bigint | null; username: string | null; role: RoleName }) {
    if (u.telegramId !== null && this.ids.has(String(u.telegramId))) return true;
    return this.hasUsername(u.username) && (!this.byId || u.role === "TEACHER");
  }

  hasUsername(username?: string | null) {
    return this.usernames.has(normUsername(username));
  }
}
