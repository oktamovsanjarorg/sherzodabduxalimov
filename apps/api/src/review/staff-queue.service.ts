import { Injectable } from "@nestjs/common";
import type { Keyboard } from "../notify/notify.service";
import { staffCardHtml } from "../notify/rich";
import { ParentsService } from "../parents/parents.service";
import { PrismaService } from "../prisma/prisma.service";
import { waitingReceipts } from "../billing/chat-receipt-link";
import { StudentsService } from "../students/students.service";

/** Botdagi /navbat ko'rinishi: bitta xabar, tahrirlanib boradi */
export interface QueueView {
  rich: string;
  text: string;
  keyboard: Keyboard;
}

/** Callback data 64 baytdan oshmasin: "q99|c|st:l:<id>:<id>" = 64 */
const MAX_ITEMS = 99;

/**
 * Ustozning ko'rib chiqish navbati: admin paneldagi «Ko'rib chiqish kerak» bilan bir xil ro'yxat
 * (yangi o'quvchilar) + kutayotgan ota-ona so'rovlari. Avval ota-onalar (ular javob kutyapti), keyin eng eski o'quvchi.
 * Holat saqlanmaydi: tugmada faqat tartib raqami bor, hal qilingan yozuv ro'yxatdan o'zi tushib qoladi.
 */
@Injectable()
export class StaffQueueService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly students: StudentsService,
    private readonly parents: ParentsService,
  ) {}

  private async items(): Promise<{ kind: "st" | "pl"; id: string }[]> {
    const [links, { rows: newcomers }] = await Promise.all([
      this.prisma.parentLink.findMany({ where: { status: "PENDING" }, orderBy: { createdAt: "asc" }, select: { id: true }, take: MAX_ITEMS }),
      this.students.newcomers(),
    ]);
    const st = [...newcomers].reverse().map((n) => ({ kind: "st" as const, id: n.studentId }));
    return [...links.map((l) => ({ kind: "pl" as const, id: l.id })), ...st].slice(0, MAX_ITEMS);
  }

  /** Jadval: nechta va qanaqa so'rov kutyapti. note: yuqorida qisqa holat ("Hammasi ko'rib chiqildi") */
  async summary(note?: string): Promise<QueueView> {
    const [items, pays] = await Promise.all([this.items(), waitingReceipts(this.prisma)]);
    const st = items.filter((i) => i.kind === "st").length;
    const pl = items.length - st;
    const payText = pays ? `${pays} · admin panelda` : "0";
    const footer = items.length ? "Birma-bir koʻrib chiqing: «Keyinroq» bilan oʻtkazib yuborish mumkin" : "Bot orqali koʻrib chiqiladigan soʻrov yoʻq";
    return {
      rich: staffCardHtml({
        title: "📋 Kutayotganlar",
        subject: note,
        rows: [
          ["Ota-ona soʻrovi", String(pl)],
          ["Yangi oʻquvchi", String(st)],
          ["Toʻlov cheki", payText],
        ],
        footer,
      }),
      text: [`📋 <b>Kutayotganlar</b>`, note, `Ota-ona soʻrovi: ${pl}`, `Yangi oʻquvchi: ${st}`, `Toʻlov cheki: ${payText}`].filter(Boolean).join("\n"),
      keyboard: items.length ? [[{ text: `▶️ Koʻrib chiqish (${items.length})`, data: "q:s:0", style: "primary" }]] : [],
    };
  }

  /** n-chi so'rov kartasi: amal tugmalari (q<n>| bilan) + Keyinroq / Tugatish. Ro'yxat tugasa — jadval */
  async card(n: number): Promise<QueueView> {
    const items = await this.items();
    if (!items.length) return this.summary("✅ Hammasi koʻrib chiqildi");
    const i = n % items.length;
    const it = items[i];
    if (!it) return this.summary();
    const c = it.kind === "st" ? await this.students.reviewCard(it.id) : await this.parents.parentCard(it.id);
    if (!c) return this.summary();
    const pos = `${i + 1}/${items.length}`;
    const keyboard: Keyboard = [
      ...c.keyboard.map((row) => row.map((b) => ({ ...b, data: `q${i}|${b.data}` }))),
      [
        { text: "⏭ Keyinroq", data: `q:s:${i + 1}` },
        { text: "⏹ Tugatish", data: "q:x" },
      ],
    ];
    return { rich: `<p>📋 Kutayotganlar · <b>${pos}</b></p>${c.rich}`, text: `📋 Kutayotganlar · <b>${pos}</b>\n\n${c.text}`, keyboard };
  }
}
