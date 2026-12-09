import type { Prisma } from "@onatili/db";
import { canPreviewParents } from "@onatili/shared";
import type { JwtUser } from "../auth/decorators";

/**
 * Natija sahifasi, esse varog'i va ovozli izohni kim ko'ra oladi: o'quvchining o'zi, ustoz tasdiqlagan ota-onasi
 * yoki «ota-ona ko'rinishi»ni ochgan xodim (admin panelda ham shu natijalarni ko'radi)
 */
export const visibleStudent = (user: JwtUser): Prisma.StudentProfileWhereInput =>
  canPreviewParents(user) ? {} : { OR: [{ userId: user.sub }, { parents: { some: { parentId: user.sub, status: "APPROVED" } } }] };
