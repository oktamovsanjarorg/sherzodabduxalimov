import { Body, Controller, Get, HttpCode, Param, Post, Query, Res } from "@nestjs/common";
import { receiptAcceptInput } from "@onatili/shared";
import type { FastifyReply } from "fastify";
import { parse } from "../admin/zod";
import { CurrentUser, type JwtUser, Perm } from "../auth/decorators";
import { ChatReceiptService } from "./chat-receipt.service";

/** Botga yuborilgan cheklar (To'lovlar tepasida). Faqat to'lovlarni ko'ra oladigan xodim */
@Perm("PAYMENTS")
@Controller("admin/chat-receipts")
export class ChatReceiptController {
  constructor(private readonly svc: ChatReceiptService) {}

  @Get() list(@Query("status") status?: string) {
    return this.svc.list(status === "ACCEPTED" || status === "DISMISSED" ? status : "PENDING");
  }

  @Get(":id/image") async image(@Param("id") id: string, @Query("n") n: string | undefined, @Res() res: FastifyReply) {
    const f = await this.svc.image(id, Number(n) || 0);
    return res.header("Content-Type", f.mime).header("Cache-Control", "private, no-store").send(f.data);
  }

  @Post(":id/accept") @HttpCode(200) accept(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: unknown) {
    return this.svc.accept(u.sub, id, parse(receiptAcceptInput, b).lines);
  }

  @Post(":id/undo") @HttpCode(200) undo(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.svc.undo(u.sub, id);
  }

  @Post(":id/dismiss") @HttpCode(200) dismiss(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.svc.dismiss(u.sub, id, false);
  }

  @Post(":id/restore") @HttpCode(200) restore(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.svc.dismiss(u.sub, id, true);
  }
}
