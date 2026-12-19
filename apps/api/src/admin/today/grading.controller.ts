import { BadRequestException, Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import type { GradingClaim, GradingItem, GradingPace } from "@onatili/shared";
import { z } from "zod";
import { CurrentUser, Perm, type JwtUser } from "../../auth/decorators";
import { PrismaService } from "../../prisma/prisma.service";
import { parse } from "../zod";
import { CLAIM_KEY, GradingClaims } from "./grading-claims";
import { gradingItems } from "./grading-items";
import { gradingPace } from "./grading-pace";

const key = z.string().regex(CLAIM_KEY);

/** Baholash: ishni band qilish (F-06) va tezlik o'lchovi */
@Perm("ESSAYS")
@Controller("admin/grading")
export class GradingController {
  constructor(
    private readonly claims: GradingClaims,
    private readonly prisma: PrismaService,
  ) {}

  @Post("claim")
  @HttpCode(200)
  claim(@CurrentUser() u: JwtUser, @Body() b: unknown): Promise<GradingClaim> {
    return this.claims.claim(u.sub, parse(z.object({ key }), b).key);
  }

  @Post("release")
  @HttpCode(200)
  async release(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    await this.claims.release(u.sub, parse(z.object({ key }), b).key);
    return { ok: true as const };
  }

  /** Ro'yxatdagi «Kim oldi» ustuni: faqat boshqa xodim band qilganlar */
  @Post("claims")
  @HttpCode(200)
  holders(@CurrentUser() u: JwtUser, @Body() b: unknown): Promise<Record<string, string>> {
    const { keys } = parse(z.object({ keys: z.array(key).max(300) }), b);
    if (keys.length > 300) throw new BadRequestException("Juda koʻp kalit");
    return this.claims.holders(u.sub, keys);
  }

  /** Navbatdagi eng eski ishlar: ro'yxat qatorlari */
  @Get("items")
  async items(): Promise<GradingItem[]> {
    return (await gradingItems(this.prisma)).items;
  }

  @Get("pace")
  pace(): Promise<GradingPace> {
    return gradingPace(this.prisma);
  }
}
