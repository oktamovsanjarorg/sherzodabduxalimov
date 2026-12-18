import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadEnv } from "../src/config/env";
import { Owners } from "../src/staff/owners";
import { OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900003201, stranger: 900003202, oldTeacher: 900003203 };
const ids = Object.values(TG).map(BigInt);
const cleanup = () => prisma.user.deleteMany({ where: { telegramId: { in: ids } } });

describe("Ega huquqi Telegram ID bo'yicha (OWNER_IDS, e2e)", () => {
  let app: NestFastifyApplication;
  beforeAll(async () => {
    await cleanup();
    app = await createApp([], { env: { OWNER_IDS: `${TG.owner}, 900003299` } });
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("OWNER_USERNAMES dagi nom bilan, lekin boshqa ID dan kirgan odam STUDENT bo'ladi", async () => {
    const s = await login(app, TG.stranger, "Begona", OWNER);
    expect(s.role).toBe("STUDENT");
    expect((await app.inject({ method: "GET", url: "/api/admin/staff", headers: s.headers })).statusCode).toBe(403);
  });

  it("ro'yxatdagi ID username'siz ham, boshqa username bilan ham TEACHER bo'ladi", async () => {
    expect((await login(app, TG.owner, "Ega")).role).toBe("TEACHER");
    expect((await login(app, TG.owner, "Ega", "e2e_yangi_nom")).role).toBe("TEACHER");
  });

  it("bazadagi mavjud ustoz o'zgarmaydi; ega sifatida o'chirib bo'lmaydi", async () => {
    await prisma.user.updateMany({ where: { telegramId: BigInt(TG.stranger) }, data: { username: null } });
    await prisma.user.create({ data: { telegramId: BigInt(TG.oldTeacher), firstName: "Ustoz", username: OWNER, role: "TEACHER" } });
    const old = await login(app, TG.oldTeacher, "Ustoz", OWNER);
    expect(old.role).toBe("TEACHER");

    const owner = await login(app, TG.owner, "Ega");
    const { staff } = (await app.inject({ method: "GET", url: "/api/admin/staff", headers: owner.headers })).json();
    const row = (id: string) => staff.find((s: { id: string }) => s.id === id);
    expect(row(owner.userId).isOwner).toBe(true);
    expect(row(old.userId).isOwner).toBe(true);
    expect(row(owner.userId)).not.toHaveProperty("telegramId");
    const del = (by: typeof owner, id: string) => app.inject({ method: "DELETE", url: `/api/admin/staff/${id}`, headers: by.headers });
    expect((await del(old, owner.userId)).statusCode).toBe(403);
    expect((await del(owner, old.userId)).statusCode).toBe(403);
  });
});

describe("Owners: .env qiymatlari", () => {
  const base = { BOT_TOKEN: "1:T", JWT_SECRET: "x".repeat(16), OWNER_USERNAMES: "ustoz" };
  const grants = (OWNER_IDS: string | undefined, id: number, username?: string) => new Owners(loadEnv({ ...base, OWNER_IDS })).grants({ id, username });

  it("OWNER_IDS yo'q, bo'sh yoki faqat izoh bo'lsa username ishlaydi (o'tish davri)", () => {
    for (const v of [undefined, "", "   # egalar ID'si"]) expect(grants(v, 5, "@Ustoz")).toBe(true);
    expect(grants("", 5, "boshqa")).toBe(false);
  });

  it("xato yozilgan ID username usulini qaytarib yoqmaydi", () => {
    expect(grants("@ustoz", 5, "ustoz")).toBe(false);
    expect(grants("abc,42 # izoh", 42)).toBe(true);
  });
});
