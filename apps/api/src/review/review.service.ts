import { HttpException, Injectable } from "@nestjs/common";
import type { Keyboard } from "../notify/notify.service";
import { fullName } from "../advisor/facts";
import { resolvedCardHtml } from "../notify/rich";
import { esc } from "../notify/telegram";
import { ParentsService } from "../parents/parents.service";
import { PrismaService } from "../prisma/prisma.service";
import { StudentsService } from "../students/students.service";
import { StaffQueueService, type QueueView } from "./staff-queue.service";

export interface ReviewReply {
  toast: string;
  alert?: boolean;
  /** Xabar sarlavha + shu natijaga qisqaradi, tugmalar olib tashlanadi */
  result?: string;
  /** Tugmalarni almashtiradi; null: olib tashlaydi */
  keyboard?: Keyboard | null;
  /** Rich xabar uchun hal qilingan ko'rinish (html): kim haqida + natija */
  rich?: string;
  /** /navbat xabari: shu ko'rinishga tahrirlanadi */
  queue?: QueueView;
}

const DONE: ReviewReply = { toast: "Allaqachon ko'rib chiqilgan", result: "☑️ Allaqachon ko'rib chiqilgan" };
const CONFIRM_PROMPT: Record<string, string> = { "st:l": "✅ Ha, birlashtirish", "st:b": "✅ Ha, bloklash", "pl:r": "✅ Ha, rad etish" };
/** Tasdiq tugmasi rangi: bloklash va rad etish qizil, birlashtirish ko'k */
const CONFIRM_STYLE: Record<string, "danger" | "primary"> = { "st:l": "primary", "st:b": "danger", "pl:r": "danger" };

/** Ustozga kelgan xabardagi tugmalar. data: "st:g:<student>:<group>"; "c|" bilan boshlansa, avval tasdiq so'raladi */
@Injectable()
export class ReviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly students: StudentsService,
    private readonly parents: ParentsService,
    private readonly queue: StaffQueueService,
  ) {}

  async handle(telegramId: number, data: string): Promise<ReviewReply> {
    const q = /^q(\d+)\|(.+)$/.exec(data);
    if (q || data.startsWith("q:")) return this.queueTap(telegramId, data, q);
    // Amaldan oldin: birlashtirish/bloklashdan keyin ism o'zgarishi mumkin
    const head = await this.head(data).catch(() => null);
    const reply = await this.decide(telegramId, data);
    return reply.result && head ? { ...reply, rich: resolvedCardHtml(head, reply.result) } : reply;
  }

  async isTeacher(telegramId: number) {
    const u = await this.prisma.user.findUnique({ where: { telegramId: BigInt(telegramId) }, select: { role: true, isBlocked: true } });
    return u?.role === "TEACHER" && !u.isBlocked;
  }

  /** /navbat xabaridagi tugmalar: q:s:<n> — n-chi karta, q:x — tugatish, q<n>|<amal> — amal, keyin shu o'rindagi keyingisi */
  private async queueTap(telegramId: number, data: string, q: RegExpExecArray | null): Promise<ReviewReply> {
    if (!(await this.isTeacher(telegramId))) return { toast: "Bu amal faqat ustoz uchun", alert: true };
    if (data === "q:x") return { toast: "", queue: await this.queue.summary("⏹ Ko'rib chiqish to'xtatildi") };
    const nav = /^q:s:(\d+)$/.exec(data);
    if (nav) return { toast: "", queue: await this.queue.card(Number(nav[1])) };
    if (!q) return { toast: "Tugma eskirgan", queue: await this.queue.summary() };
    const [, pos, inner] = q as unknown as [string, string, string];
    if (/^(st|pl):v:/.test(inner)) return { toast: "", queue: await this.queue.card(Number(pos)) };
    const r = await this.decide(telegramId, inner);
    if (r.alert) return r;
    // Qaytarib bo'lmaydigan amal: tasdiq tugmalari ham navbat ichida qoladi; «Orqaga» — shu karta
    if (r.keyboard)
      return {
        toast: r.toast,
        keyboard: r.keyboard.map((row) => row.map((b) => ({ ...b, data: /^(st|pl):v:/.test(b.data) ? `q:s:${pos}` : `q${pos}|${b.data}` }))),
      };
    return { toast: r.result ?? r.toast, queue: await this.queue.card(Number(pos)) };
  }

  /** Hal qilingan rich kartaning birinchi qatori: kim haqida edi */
  private async head(data: string): Promise<string | null> {
    const m = /^(?:c\|)?(st|pl):[a-z]:([^:]+)/.exec(data);
    if (!m) return null;
    if (m[1] === "st") {
      const sp = await this.prisma.studentProfile.findUnique({ where: { id: m[2] }, select: { user: { select: { firstName: true, lastName: true } } } });
      return sp ? `🆕 Yangi o'quvchi: <b>${esc(fullName(sp.user))}</b>` : null;
    }
    const l = await this.prisma.parentLink.findUnique({
      where: { id: m[2] },
      select: { parent: { select: { firstName: true, lastName: true } }, student: { select: { user: { select: { firstName: true, lastName: true } } } } },
    });
    return l ? `👨‍👩‍👦 Ota-ona so'rovi: <b>${esc(fullName(l.parent))}</b> → <b>${esc(fullName(l.student.user))}</b>` : null;
  }

  private async decide(telegramId: number, data: string): Promise<ReviewReply> {
    const actor = await this.prisma.user.findUnique({ where: { telegramId: BigInt(telegramId) }, select: { id: true, role: true, isBlocked: true } });
    if (actor?.role !== "TEACHER" || actor.isBlocked) return { toast: "Bu amal faqat ustoz uchun", alert: true };
    const m = /^(c\|)?(st|pl):([a-z]):([^:]+)(?::([^:]+))?$/.exec(data);
    if (!m) return { toast: "Tugma eskirgan", keyboard: null };
    const [, ask, kind, op, id, arg] = m as unknown as [string, string | undefined, "st" | "pl", string, string, string | undefined];
    const action = data.replace(/^c\|/, "");
    try {
      const open = kind === "st" ? await this.students.isAwaitingReview(id) : await this.parents.isAwaitingReview(id);
      if (!open) return DONE;
      if (ask)
        return {
          toast: "Qaytarib bo'lmaydi: tekshirib tasdiqlang",
          keyboard: [
            [
              { text: CONFIRM_PROMPT[`${kind}:${op}`] ?? "✅ Ha", data: action, style: CONFIRM_STYLE[`${kind}:${op}`] },
              { text: "⬅️ Orqaga", data: `${kind}:v:${id}` },
            ],
          ],
        };
      if (op === "v")
        return { toast: "", keyboard: kind === "st" ? ((await this.students.reviewCard(id))?.keyboard ?? null) : this.parents.reviewKeyboard(id) };
      const result = kind === "st" ? await this.student(actor.id, op, id, arg) : await this.parent(actor.id, op, id);
      return result ? { toast: "Bajarildi", result } : { toast: "Tugma eskirgan", keyboard: null };
    } catch (e) {
      if (e instanceof HttpException) return { toast: e.message, alert: true };
      throw e;
    }
  }

  private async student(actorId: string, op: string, id: string, arg?: string) {
    if (op === "g" && arg) {
      const group = await this.prisma.group.findUnique({ where: { id: arg }, select: { name: true } });
      await this.students.accept(actorId, id, arg);
      return `✅ ${group?.name ?? ""} guruhiga qo'shildi`;
    }
    if (op === "o") {
      await this.students.accept(actorId, id, null);
      return "✅ Online o'quvchi sifatida qoldi";
    }
    if (op === "l" && arg) {
      const { name } = await this.students.linkToPlaceholder(actorId, id, arg);
      return `🔗 ${name} bilan birlashtirildi`;
    }
    if (op === "b") {
      await this.students.setBlocked(actorId, id, true, "Begona: ustoz o'quvchisi emas");
      return "🚫 Bloklandi";
    }
    return null;
  }

  private async parent(actorId: string, op: string, id: string) {
    if (op === "a") {
      await this.parents.approve(actorId, id);
      return "✅ Tasdiqlandi";
    }
    if (op === "r") {
      await this.parents.reject(actorId, id, "Ustoz tasdiqlamadi");
      return "❌ Rad etildi";
    }
    return null;
  }
}
