import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { z } from "zod";
import { Auth, Ctx } from "../common/auth.decorator.js";
import type { AuthContext } from "../common/auth.types.js";
import { parse } from "../common/zod.js";
import { productDto } from "../catalogue/serializers.js";
import { priceItems, priceItemsStrict } from "./unit-price.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { quote, type Market } from "../pricing/pricing.js";


const MAX_QTY = 100;

const addSchema = z.object({
  designId: z.string().uuid(),
  paper: z.string().min(1).max(60),
  finish: z.string().min(1).max(40),
  tier: z.enum(["GENERAL", "PREMIUM"]).default("GENERAL"),
  quantity: z.coerce.number().int().min(1).max(MAX_QTY),
});
const updateSchema = z.object({
  quantity: z.coerce.number().int().min(1).max(MAX_QTY).optional(),
  paper: z.string().min(1).max(60).optional(),
  tier: z.enum(["GENERAL", "PREMIUM"]).optional(),
});

@Controller("cart")
@Auth({ audience: "shop", roles: ["CUSTOMER"] })
export class CartController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get()
  async get(@Ctx() ctx: AuthContext, @Query("market") m?: string, @Query("region") region?: string) {
    const market: Market = "US";
    const items = await this.prisma.cartItem.findMany({
      where: { userId: ctx.user.id },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        userId: true,
        productId: true,
        designId: true,
        paper: true,
        finish: true,
        tier: true,
        quantity: true,
        createdAt: true,
        product: true,
        design: {
          select: {
            id: true,
            panelFiles: true,
            layout: {
              select: {
                id: true,
                name: true,
                enabled: true,
                status: true,
                price: true,
              },
            },
          },
        },
      },
    });
    const priced = await priceItems(this.prisma, market, items);
    const lines = items.map((i, idx) => ({ unitAmount: priced[idx]!.unit, quantity: i.quantity }));
    return {
      items: items.map((i, idx) => ({
        id: i.id,
        designId: i.designId,
        product: productDto(i.product),
        paper: i.paper,
        finish: i.finish,
        tier: i.tier,
        unit: { base: priced[idx]!.base, paper: priced[idx]!.paper, premium: priced[idx]!.premium, total: priced[idx]!.unit },
        problem: priced[idx]!.problem,
        quantity: i.quantity,
        previewPanel: i.product.panels.includes("front") ? "front" : i.product.panels[0],
        lineTotal: quote(market, [lines[idx]!]).lines[0]!.net,
      })),
      quote: quote(market, lines, region),
    };
  }

  @Post()
  async add(@Ctx() ctx: AuthContext, @Body() body: unknown) {
    const dto = parse(addSchema, body);
    const design = await this.prisma.design.findFirst({
      where: { id: dto.designId, userId: ctx.user.id },
      include: {
        product: true,
        layout: {
          select: { id: true, name: true, enabled: true, status: true, price: true },
        },
      },
    });
    if (!design) throw new NotFoundException("Design not found.");
    const p = design.product;
    if (!p.enabled) throw new BadRequestException("That card is not available right now.");
    if (!p.finishes.includes(dto.finish)) throw new BadRequestException("Choose a finish that this card offers.");
    await priceItemsStrict(this.prisma, "US", [{ paper: dto.paper, tier: dto.tier, product: p, design }]);
    const files = design.panelFiles as Record<string, string>;
    if (!p.panels.every((id) => files[id])) {
      throw new BadRequestException("The proof for this design is incomplete. Open the design and review it again.");
    }
    const item = await this.prisma.cartItem.create({
      data: { userId: ctx.user.id, productId: p.id, designId: design.id, paper: dto.paper, finish: dto.finish, tier: dto.tier, quantity: dto.quantity },
    });
    return { id: item.id };
  }

  @Patch(":id")
  async setQty(@Ctx() ctx: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    const dto = parse(updateSchema, body);
    const item = await this.prisma.cartItem.findFirst({
      where: { id, userId: ctx.user.id },
      include: {
        product: true,
        design: {
          select: {
            id: true,
            layout: {
              select: { id: true, name: true, enabled: true, status: true, price: true },
            },
          },
        },
      },
    });
    if (!item) throw new NotFoundException();
    const paper = dto.paper ?? item.paper;
    const tier = dto.tier ?? item.tier;
    if (dto.paper || dto.tier) await priceItemsStrict(this.prisma, "US", [{ paper, tier, product: item.product, design: item.design }]);
    await this.prisma.cartItem.update({ where: { id }, data: { quantity: dto.quantity ?? item.quantity, paper, tier } });
    return { ok: true };
  }

  @Delete(":id")
  @HttpCode(200)
  async remove(@Ctx() ctx: AuthContext, @Param("id") id: string) {
    await this.prisma.cartItem.deleteMany({ where: { id, userId: ctx.user.id } });
    return { ok: true };
  }
}
