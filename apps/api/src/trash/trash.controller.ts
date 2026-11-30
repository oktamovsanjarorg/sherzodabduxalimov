import { Controller, Delete, Get, HttpCode, Param, Post } from "@nestjs/common";
import { CurrentUser, type JwtUser, Perm } from "../auth/decorators";
import { TrashService } from "./trash.service";

/** Korzinka: ko'rish, tiklash va butunlay o'chirish — faqat ega */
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

  @Delete(":id") purge(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.trash.purge(id, u.sub);
  }
}
