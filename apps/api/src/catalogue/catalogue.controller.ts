import {
  BadRequestException,
  Body,
  ConflictException,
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
import { Auth, ClientIp, Ctx } from "../common/auth.decorator.js";
import type { AuthContext } from "../common/auth.types.js";
import { AuditService } from "../common/audit.service.js";
import { parse } from "../common/zod.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { productDto } from "./serializers.js";

const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes.").min(2).max(60);
const mm = z.coerce.number().min(20, "At least 20 mm.").max(1000, "At most 1000 mm.");
const price = z.object({ amount: z.coerce.number().int().min(0).max(10_000_00) });
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #FBF7F1.");
const PANEL_IDS = ["front", "back", "outside-back", "inside-left", "inside-right"] as const;

export const productSchema = z.object({
  slug,
  name: z.string().trim().min(2).max(80),
  blurb: z.string().trim().min(2).max(300),
  flatW: mm,
  flatH: mm,
  foldedW: mm.nullable().optional(),
  foldedH: mm.nullable().optional(),
  panels: z.array(z.enum(PANEL_IDS)).min(1).max(4),
  bleedMm: z.coerce.number().min(0).max(10),
  safeMm: z.coerce.number().min(0).max(20),
  papers: z.array(z.string().trim().min(2).max(60)).min(1).max(8),
  finishes: z.array(z.string().trim().min(2).max(40)).min(1).max(6),
  prices: z.object({ US: price }),
  enabled: z.boolean(),
  allowDownload: z.boolean().optional(),
  disabledReason: z.string().trim().max(200).nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
});

function withCurrency(p: z.infer<typeof productSchema>["prices"]) {
  return { US: { ...p.US, currency: "USD" } };
}

/** Public catalogue (cached by the storefront). */
@Controller()
export class CatalogueController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get("products")
  async products() {
    const rows = await this.prisma.product.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
    return rows.map(productDto);
  }

  @Get("products/:slug")
  async product(@Param("slug") s: string) {
    const p = await this.prisma.product.findUnique({ where: { slug: s } });
    if (!p) throw new NotFoundException("Card not found.");
    return productDto(p);
  }
}

/** Catalogue management: admin only. */
@Controller("admin")
@Auth({ audience: "staff", roles: ["ADMIN"] })
export class AdminCatalogueController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  @Get("products")
  async list() {
    return (await this.prisma.product.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] })).map(productDto);
  }

  @Post("products")
  async create(@Ctx() ctx: AuthContext, @Body() body: unknown, @ClientIp() ip: string) {
    const d = parse(productSchema, body);
    this.checkFold(d);
    await this.checkPapers(d.papers, []);
    if (await this.prisma.product.findUnique({ where: { slug: d.slug } })) {
      throw new ConflictException({ statusCode: 409, message: "That address (slug) is already used.", fields: { slug: "Already used." } });
    }
    const p = await this.prisma.product.create({ data: this.data(d) });
    await this.audit.log(ctx, "product.create", "Product", p.id, { slug: p.slug }, ip);
    return productDto(p);
  }

  @Patch("products/:id")
  async update(@Ctx() ctx: AuthContext, @Param("id") id: string, @Body() body: unknown, @ClientIp() ip: string) {
    const d = parse(productSchema, body);
    this.checkFold(d);
    const existing = await this.prisma.product.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException();
    await this.checkPapers(d.papers, existing.papers);
    const clash = await this.prisma.product.findFirst({ where: { slug: d.slug, NOT: { id } } });
    if (clash) throw new ConflictException({ statusCode: 409, message: "That address (slug) is already used.", fields: { slug: "Already used." } });
    const p = await this.prisma.product.update({ where: { id }, data: this.data(d) });
    await this.audit.log(ctx, "product.update", "Product", p.id, { slug: p.slug, enabled: p.enabled }, ip);
    return productDto(p);
  }

  @Delete("products/:id")
  @HttpCode(200)
  async remove(@Ctx() ctx: AuthContext, @Param("id") id: string, @ClientIp() ip: string) {
    const used = await this.prisma.design.count({ where: { productId: id } });
    if (used > 0) {
      throw new ConflictException("This card has designs or orders, so it cannot be deleted. Disable it instead.");
    }
    await this.prisma.product.delete({ where: { id } }).catch(() => {
      throw new NotFoundException();
    });
    await this.audit.log(ctx, "product.delete", "Product", id, undefined, ip);
    return { ok: true };
  }

  /** Papers must come from the admin's materials list. A paper the card already had may stay even if it was turned off since. */
  private async checkPapers(papers: string[], alreadyOnCard: string[]) {
    const active = new Set((await this.prisma.material.findMany({ where: { active: true }, select: { name: true } })).map((m) => m.name));
    const bad = papers.filter((p) => !active.has(p) && !alreadyOnCard.includes(p));
    if (bad.length) {
      throw new BadRequestException({ statusCode: 400, message: `Choose papers from the materials list. Not available: ${bad.join(", ")}.`, fields: { papers: "Choose from the materials list." } });
    }
  }

  private checkFold(d: z.infer<typeof productSchema>) {
    if ((d.foldedW == null) !== (d.foldedH == null)) {
      throw new BadRequestException({ statusCode: 400, message: "Enter both folded width and height, or neither.", fields: { foldedW: "Enter both or neither." } });
    }
  }

  private data(d: z.infer<typeof productSchema>) {
    return {
      slug: d.slug,
      name: d.name,
      blurb: d.blurb,
      flatW: d.flatW,
      flatH: d.flatH,
      foldedW: d.foldedW ?? null,
      foldedH: d.foldedH ?? null,
      panels: d.panels,
      bleedMm: d.bleedMm,
      safeMm: d.safeMm,
      papers: d.papers,
      finishes: d.finishes,
      prices: withCurrency(d.prices),
      enabled: d.enabled,
      allowDownload: d.allowDownload ?? false,
      disabledReason: d.enabled ? null : (d.disabledReason ?? null),
      sortOrder: d.sortOrder ?? 0,
    };
  }
}
