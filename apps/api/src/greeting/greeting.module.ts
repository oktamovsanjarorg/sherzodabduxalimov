import { Controller, Get, Module, Post } from "@nestjs/common";
import type { GreetingView } from "@onatili/shared";
import { CurrentUser, type JwtUser, Roles } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";
import { greetingOpen, SEEN_KEY } from "./greeting";

/** Bir martalik tabrik daftari (greeting.ts): faqat ega so'raydi, faqat bittasiga ochiladi */
@Roles("TEACHER")
@Controller("admin/greeting")
export class GreetingController {
  constructor(private readonly prisma: PrismaService) {}

  @Get() async view(@CurrentUser() u: JwtUser): Promise<GreetingView> {
    const [open, students, parents] = await Promise.all([
      greetingOpen(this.prisma, u.sub),
      this.prisma.user.count({ where: { role: "STUDENT" } }),
      this.prisma.user.count({ where: { role: "PARENT" } }),
    ]);
    return { open, students, parents };
  }

  /** Oxirigacha o'qildi: boshqa qurilmada ham qayta chiqmaydi. Boshqa egada (namuna ko'rish) hech narsa yozilmaydi */
  @Post("seen") async seen(@CurrentUser() u: JwtUser) {
    if (await greetingOpen(this.prisma, u.sub))
      await this.prisma.appSetting.upsert({ where: { key: SEEN_KEY }, create: { key: SEEN_KEY, value: { at: new Date().toISOString() } }, update: {} });
    return { ok: true };
  }
}

@Module({ controllers: [GreetingController] })
export class GreetingModule {}
