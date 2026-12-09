import { fullName } from "../advisor/facts";
import { staffCardHtml } from "../notify/rich";
import { esc } from "../notify/telegram";
import { PrismaService } from "../prisma/prisma.service";

/** Ustozga ko'rsatiladigan ogohlantirishlar. no_student_phone yo'q: raqamsiz o'quvchi ko'p, u shubha belgisi emas */
export const FLAG_WARNINGS: Record<string, string> = {
  same_phone: "Raqami o'quvchi raqami bilan bir xil",
  student_activity: "Bu hisob ilovada dars yoki test ishlagan: o'quvchining o'zi bo'lishi mumkin",
  many_children: "Ko'p o'quvchiga ulanmoqda",
};

/** Ustozga boradigan ota-ona so'rovi kartasi (darhol xabar va /navbat uchun bir xil): oddiy matn va rich */
export async function parentCardFor(prisma: PrismaService, id: string): Promise<{ text: string; rich: string } | null> {
  const l = await prisma.parentLink.findUnique({
    where: { id },
    select: {
      phone: true,
      relation: true,
      flags: true,
      parent: { select: { firstName: true, lastName: true } },
      student: { select: { group: { select: { name: true } }, user: { select: { firstName: true, lastName: true, nameLocked: true } } } },
    },
  });
  if (!l) return null;
  const parent = esc(fullName(l.parent));
  const child = esc(fullName(l.student.user));
  const group = l.student.group?.name;
  const phone = l.phone ? esc(l.phone) : "yo'q";
  const unnamed = l.student.user.nameLocked ? [] : ["O'quvchi ismini hali yozmagan (Telegram'dagi nomi)"];
  const warnings = l.flags.flatMap((f) => (FLAG_WARNINGS[f] ? [FLAG_WARNINGS[f]] : []));
  const text = [
    // Birinchi qator yolg'iz qolsa ham tushunarli: hal qilingach xabar shu qator + natijaga qisqaradi
    `👨‍👩‍👦 Ota-ona so'rovi: <b>${parent}</b> → <b>${child}</b>`,
    ...(l.relation ? [`Kim: ${esc(l.relation)}`] : []),
    `Telefon: ${phone}`,
    ...unnamed,
    `Guruh: ${group ? esc(group) : "yo'q"}`,
    ...warnings.map((w) => `⚠️ ${w}`),
    "\nRaqamga qo'ng'iroq qilib tekshiring.",
  ].join("\n");
  const rich = staffCardHtml({
    title: "👨‍👩‍👦 Ota-ona so'rovi",
    subject: `${parent} → ${child}`,
    rows: [
      ["Kim", l.relation && esc(l.relation)],
      ["Telefon", phone],
      ["Guruh", group ? esc(group) : "yo'q"],
    ],
    warnings: [...unnamed, ...warnings],
    footer: "Raqamga qo'ng'iroq qilib tekshiring",
  });
  return { text, rich };
}
