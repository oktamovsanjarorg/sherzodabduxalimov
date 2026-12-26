import { PrismaClient } from "@onatili/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { announceReleaseNotes, releaseNoteText } from "../src/release/announce-notes";
import { RELEASE_NOTES } from "../src/release/notes";

const prisma = new PrismaClient();
const TG = { teacher: 900001501, assistant: 900001502, blocked: 900001503 };
const notes = [
  { id: "e2e-ikkinchi", title: "Ikkinchi", items: ["b"] },
  { id: "e2e-birinchi", title: "Birinchi", items: ["a"] },
];

async function cleanup() {
  await prisma.appSetting.deleteMany({ where: { key: { startsWith: "release-note:e2e-" } } });
  await prisma.user.deleteMany({ where: { telegramId: { in: Object.values(TG).map(BigInt) } } });
}

describe("Yangiliklar: deploy'dan keyin ustozlarga bir marta (e2e)", () => {
  beforeAll(async () => {
    await cleanup();
    await prisma.user.createMany({
      data: [
        { telegramId: BigInt(TG.teacher), firstName: "Ustoz", role: "TEACHER" },
        { telegramId: BigInt(TG.assistant), firstName: "Yordamchi", role: "ASSISTANT" },
        { telegramId: BigInt(TG.blocked), firstName: "Bloklangan", role: "TEACHER", isBlocked: true },
      ],
    });
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  it("faqat faol ustozlarga, eskisidan yangisiga, qayta ishga tushganda takrorlanmaydi", async () => {
    const sent: [string, string][] = [];
    const send = async (chatId: string, text: string) => sent.push([chatId, text]);
    expect(await announceReleaseNotes(prisma, send, notes)).toBe(2);
    const mine = sent.filter(([c]) => Object.values(TG).map(String).includes(c));
    expect(mine.map(([c]) => c)).toEqual([String(TG.teacher), String(TG.teacher)]);
    expect(mine[0][1]).toContain("Birinchi");
    expect(mine[1][1]).toContain("Ikkinchi");
    sent.length = 0;
    expect(await announceReleaseNotes(prisma, send, notes)).toBe(0);
    expect(sent).toEqual([]);
  });

  it("yangi yozuv qo'shilganda faqat o'zi ketadi: eskilari yuborilgan, worker qayta yonsa ham bitta xabar", async () => {
    const [latest, ...older] = RELEASE_NOTES.map((n) => ({ ...n, id: `e2e-${n.id}` }));
    await prisma.appSetting.createMany({ data: older.map((n) => ({ key: `release-note:${n.id}`, value: {} })) });
    const sent: string[] = [];
    const send = async (chatId: string, text: string) => chatId === String(TG.teacher) && sent.push(text);
    // Bir nechta worker birdan yonsa ham
    await Promise.all([1, 2, 3].map(() => announceReleaseNotes(prisma, send, [latest, ...older])));
    await announceReleaseNotes(prisma, send, [latest, ...older]);
    expect(sent).toEqual([releaseNoteText(latest)]);
  });

  it("yuborilganini qayta belgilash bazada xato bermaydi (ON CONFLICT DO NOTHING)", async () => {
    const logged = new PrismaClient({ log: [{ emit: "event", level: "query" }] });
    const queries: string[] = [];
    logged.$on("query", (q) => queries.push(q.query));
    try {
      expect(await announceReleaseNotes(logged, async () => true, notes)).toBe(0);
    } finally {
      await logged.$disconnect();
    }
    const inserts = queries.filter((q) => q.startsWith("INSERT"));
    expect(inserts).toHaveLength(notes.length);
    for (const q of inserts) expect(q).toContain("ON CONFLICT DO NOTHING");
  });

  it("yangiliklar ro'yxati: id takrorlanmaydi, matn Telegram chegarasidan qisqa", () => {
    expect(new Set(RELEASE_NOTES.map((n) => n.id)).size).toBe(RELEASE_NOTES.length);
    for (const n of RELEASE_NOTES) expect(releaseNoteText(n).length).toBeLessThan(4000);
  });
});
