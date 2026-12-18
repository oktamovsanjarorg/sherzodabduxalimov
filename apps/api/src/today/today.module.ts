import { Controller, Get, Module } from "@nestjs/common";
import { CurrentUser, type JwtUser } from "../auth/decorators";
import { EssaysModule } from "../essays/essays.module";
import { ExternalModule } from "../external/external.module";
import { TodayService } from "./today.service";

/** O'quvchi ilovasi bosh sahifasi ("Bugun") uchun bitta so'rov */
@Controller("me")
export class TodayController {
  constructor(private readonly svc: TodayService) {}

  @Get("today") today(@CurrentUser() u: JwtUser) {
    return this.svc.today(u.sub);
  }
}

@Module({ imports: [EssaysModule, ExternalModule], controllers: [TodayController], providers: [TodayService] })
export class TodayModule {}
