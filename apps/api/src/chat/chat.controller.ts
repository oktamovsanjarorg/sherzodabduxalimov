import { Body, Controller, ForbiddenException, Get, HttpCode, Param, Post, Query, Res, UseGuards } from "@nestjs/common";
import { CHAT_MEDIA_KINDS, STAFF_ROLES, chatSendBody, readChatQuery } from "@onatili/shared";
import type { FastifyReply } from "fastify";
import { z } from "zod";
import { parse } from "../admin/zod";
import { can, CurrentUser, Perm, Public, type JwtUser } from "../auth/decorators";
import { InternalGuard } from "../staff/internal.guard";
import { ChatInboxService } from "./chat-inbox.service";
import { ChatService } from "./chat.service";

const inboxBody = z.object({
  telegramId: z.number().int().positive(),
  messageId: z.number().int().positive(),
  text: z.string().max(5000).nullish(),
  media: z.object({ kind: z.enum(CHAT_MEDIA_KINDS), fileId: z.string().min(1).max(300) }).nullish(),
  image: z.boolean().optional(),
  albumId: z.string().min(1).max(100).nullish(),
  replyTo: z.number().int().positive().nullish(),
  unsupported: z.boolean().optional(),
});

const logBody = z.object({
  telegramId: z.number().int().positive(),
  direction: z.enum(["IN", "OUT"]),
  text: z.string().max(5000).nullish(),
  media: z.object({ kind: z.enum(CHAT_MEDIA_KINDS), fileId: z.string().min(1).max(300) }).nullish(),
});

@Controller()
export class ChatController {
  constructor(
    private readonly chat: ChatService,
    private readonly inbox: ChatInboxService,
  ) {}

  // ---- bot (ichki): boshqa ishlovchilar olmagan har qanday xabar ----
  @Public()
  @UseGuards(InternalGuard)
  @Post("internal/inbox")
  @HttpCode(200)
  fromBot(@Body() b: unknown) {
    return this.inbox.fromBot(parse(inboxBody, b));
  }

  /** Bot: botdagi har bir jarayon (bot javoblari, /start, raqam ulashish, ism) — ustoz «Xabarlar»da ko'radi */
  @Public()
  @UseGuards(InternalGuard)
  @Post("internal/chat-log")
  @HttpCode(200)
  log(@Body() b: unknown) {
    const d = parse(logBody, b);
    return this.chat.logSystem(d.telegramId, d.direction, d.text ?? null, d.media);
  }

  // ---- ota-ona va o'quvchi (Mini App) ----
  @Get("me/chat")
  async mine(@CurrentUser() u: JwtUser) {
    return { teacher: await this.inbox.teacherName(), messages: await this.chat.messages(u.sub, false) };
  }

  @Post("me/chat")
  @HttpCode(200)
  async send(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    if (STAFF_ROLES.includes(u.role)) throw new ForbiddenException("Xodim javobni admin panelda yozadi");
    await this.chat.receive(u.sub, { text: parse(chatSendBody, b).text }, "app");
    return this.mine(u);
  }

  @Get("me/chat/media/:id")
  async myMedia(@CurrentUser() u: JwtUser, @Param("id") id: string, @Res() res: FastifyReply) {
    const f = await this.inbox.media(id, u.sub);
    return res.header("Content-Type", f.mime).header("Cache-Control", "private, max-age=3600").send(f.data);
  }

  // ---- admin ----
  @Perm("PARENTS")
  @Get("admin/chat")
  threads(@CurrentUser() u: JwtUser, @Query() params: Record<string, string | undefined>) {
    const query = readChatQuery(params);
    if (query.tags.includes("DEBTOR") && !can(u, "PAYMENTS")) throw new ForbiddenException("Qarzdorlarni koʻrish uchun «Toʻlovlar» ruxsati kerak");
    return this.inbox.threads(query);
  }

  @Perm("PARENTS")
  @Get("admin/chat/people")
  people(@Query("q") q?: string) {
    return this.inbox.people(q ?? "");
  }

  @Perm("PARENTS")
  @Get("admin/chat/media/:id")
  async media(@Param("id") id: string, @Res() res: FastifyReply) {
    const f = await this.inbox.media(id);
    return res.header("Content-Type", f.mime).header("Cache-Control", "private, max-age=3600").send(f.data);
  }

  @Perm("PARENTS")
  @Get("admin/chat/:userId")
  thread(@CurrentUser() u: JwtUser, @Param("userId") userId: string) {
    return this.inbox.thread(userId, can(u, "PAYMENTS"));
  }

  @Perm("PARENTS")
  @Post("admin/chat/:userId/reply")
  @HttpCode(200)
  async reply(@CurrentUser() u: JwtUser, @Param("userId") userId: string, @Body() b: unknown) {
    await this.chat.reply(u.sub, userId, { text: parse(chatSendBody, b).text }, "admin");
    return this.inbox.thread(userId, can(u, "PAYMENTS"));
  }

  @Perm("PARENTS")
  @Post("admin/chat/:userId/handled")
  @HttpCode(200)
  handled(@Param("userId") userId: string) {
    return this.chat.markHandled(userId);
  }
}
