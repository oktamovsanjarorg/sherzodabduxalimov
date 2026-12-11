/**
 * Boshqaruv tavsiyalari: pul va tartib (qarzdorlar, tugayotgan obunalar, to'liq kiritilmagan ma'lumot).
 * Har biri aniq ismlar va to'g'ridan-to'g'ri sahifa bilan. Yordamchi (ASSISTANT) payments'ni ko'rmaydi.
 */
import { addDays, tashkentToday, type Advice } from "@onatili/shared";
import { dateCol, ymdOf } from "../billing/offline-period";
import { payStateOf, payStateSelect } from "../billing/offline-state";
import type { PrismaService } from "../prisma/prisma.service";
import { fullName, names } from "./facts";

export async function manageAdvice(prisma: PrismaService, add: (a: Advice) => void) {
  const today = tashkentToday();
  const groups = await prisma.group.findMany({
    where: { isActive: true },
    select: {
      id: true,
      name: true,
      students: {
        where: { user: { isBlocked: false, role: "STUDENT" } },
        select: {
          id: true,
          user: { select: { firstName: true, lastName: true } },
          ...payStateSelect,
        },
      },
    },
  });

  // ---- Offline guruhlar: qarzdorlar (guruh bo'yicha) va boshlash sanasi yo'qlar ----
  const noStart: { id: string; name: string }[] = [];
  for (const g of groups) {
    const debtors: { name: string; days: number }[] = [];
    for (const s of g.students) {
      // Holat To'lovlar sahifasi bilan bir xil qoidadan: muhlatdagi, yangi va bepul o'quvchi qarzdor emas
      const { state, days } = payStateOf(s, s.feeUzs, today);
      if (state === "NO_START") noStart.push({ id: s.id, name: fullName(s.user) });
      if (state === "DEBTOR") debtors.push({ name: fullName(s.user), days });
    }
    if (!debtors.length) continue;
    debtors.sort((a, b) => b.days - a.days);
    add({
      key: `payments:debtors:${g.id}`,
      level: debtors[0].days >= 10 ? "urgent" : "important",
      area: "payments",
      count: debtors.length,
      title: `${g.name}: ${debtors.length} o'quvchi oylik to'lovni to'lamagan`,
      why: `${names(
        debtors.map((d) => `${d.name} (${d.days} kun)`),
        5,
      )}. Qavsda: to'lov kunidan beri o'tgan kun. To'lovlar sahifasidan ota-onalarga bir bosishda eslatma yuborish mumkin.`,
      action: { label: "Qarzdorlar ro'yxati", to: `/payments?tab=OFFLINE&group=${g.id}` },
    });
  }
  if (noStart.length)
    add({
      key: "payments:no-start",
      level: "important",
      area: "payments",
      count: noStart.length,
      title: `${noStart.length} offline o'quvchining o'qishni boshlagan sanasi kiritilmagan`,
      why: `${names(noStart.map((s) => s.name))}. Sana bo'lmasa to'lov davri va qarz hisoblanmaydi: o'quvchi sahifasi → Sozlamalar → «O'qishni boshlagan sana».`,
      action: { label: noStart.length === 1 ? "O'quvchini ochish" : "Birinchisini ochish", to: `/students/${noStart[0].id}?tab=settings` },
    });

  // ---- Online obunalar: 3 kun ichida tugaydiganlar ----
  const ending = await prisma.subscription.findMany({
    where: { status: "ACTIVE", endsAt: { gte: new Date(), lte: dateCol(addDays(today, 4)) }, user: { role: "STUDENT", isBlocked: false } },
    orderBy: { endsAt: "asc" },
    select: { endsAt: true, user: { select: { firstName: true, lastName: true } } },
  });
  if (ending.length)
    add({
      key: "payments:subs-ending",
      level: "idea",
      area: "payments",
      count: ending.length,
      title: `${ending.length} o'quvchining obunasi 3 kun ichida tugaydi`,
      why: `${names(ending.map((e) => `${fullName(e.user)} (${ymdOf(e.endsAt).slice(8)}.${ymdOf(e.endsAt).slice(5, 7)})`))}. Bot ularga o'zi eslatadi; uzaytirmasa darslar yopiladi.`,
      action: { label: "Obunalar", to: "/payments?tab=SUBS" },
    });
}
