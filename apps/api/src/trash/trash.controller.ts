import { Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { CurrentUser, type JwtUser, Perm } from "../auth/decorators";
import { TrashService } from "./trash.service";

/** Korzinka: ko'rish va tiklash — faqat ega. Butunlay o'chirish yo'q */
@Perm("TRASH")
@Controller("admin/trash")
export class TrashController {
  constructor(private readonly trash: TrashService) {}

  @Get() list() {
    return this.trash.list();
  }

  @Post(":id/restore") @HttpCode(200) restore(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.trash.restore(id, u.sub);
  }
}
