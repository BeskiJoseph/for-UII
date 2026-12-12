import {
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
  Put,
  Query,
} from "@nestjs/common";
import { z } from "zod";
import { Auth, ClientIp, Ctx } from "../common/auth.decorator.js";
import type { AuthContext } from "../common/auth.types.js";
import { AuditService } from "../common/audit.service.js";
import { parse } from "../common/zod.js";
import { PrismaService } from "../prisma/prisma.service.js";

/** Extra price in USD minor units (cents). Single currency: { US: { amount } }. */
const money = z.object({ amount: z.coerce.number().int().min(0).max(10_000_00) });
const marketMoney = z.object({ US: money });

const materialSchema = z.object({
  name: z.string().trim().min(2, "Enter a name.").max(60),
  surcharge: marketMoney,
  active: z.boolean(),
  sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
});

const settingsSchema = z.object({
  premiumEnabled: z.boolean(),
  premiumFee: marketMoney,
  generalDays: z.coerce.number().int().min(1, "At least 1 day.").max(60),
  premiumDays: z.coerce.number().int().min(1, "At least 1 day.").max(60),
});

const withCurrency = (m: z.infer<typeof marketMoney>) => ({
  US: { amount: m.US.amount, currency: "USD" },
});

const materialDto = (m: { id: string; name: string; surcharge: unknown; active: boolean; sortOrder: number }) => ({
  id: m.id, name: m.name, surcharge: m.surcharge as Record<"US", { amount: number; currency: string }>, active: m.active, sortOrder: m.sortOrder,
});

const DEFAULT_FEE = { US: { amount: 0, currency: "USD" } };

/** Reads the one settings row without performing writes on read paths. Safe fallback if unseeded. */
export async function loadProductionSettings(prisma: PrismaService) {
  let row = await prisma.productionSetting.findUnique({ where: { id: "main" } });
  if (!row) {
    try {
      row = await prisma.productionSetting.upsert({
        where: { id: "main" },
        update: {},
        create: { id: "main", premiumFee: DEFAULT_FEE },
      });
    } catch {
      row = (await prisma.productionSetting.findUnique({ where: { id: "main" } })) ?? {
        id: "main",
        premiumEnabled: false,
        premiumFee: DEFAULT_FEE,
        generalDays: 5,
        premiumDays: 2,
        updatedAt: new Date(),
      };
    }
  }
  return {
    premiumEnabled: row.premiumEnabled,
    premiumFee: (row.premiumFee ?? DEFAULT_FEE) as Record<"US", { amount: number; currency: string }>,
    generalDays: row.generalDays,
    premiumDays: row.premiumDays,
  };
}

/** Public: what a customer can choose at checkout for production speed. No internal fields. */
@Controller()
export class ProductionOptionsController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get("production-options")
  async options() {
    const s = await loadProductionSettings(this.prisma);
    const materials = await this.prisma.material.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
    return {
      materials: materials.map((m) => ({ name: m.name, surcharge: m.surcharge })),
      general: { days: s.generalDays },
      premium: s.premiumEnabled ? { days: s.premiumDays, fee: s.premiumFee } : null,
    };
  }
}

/** Admin: paper materials and production settings. */
@Controller("admin")
@Auth({ audience: "staff", roles: ["ADMIN"] })
export class AdminConfigController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  /* ---------- materials ---------- */

  @Get("materials")
  async materials() {
    const rows = await this.prisma.material.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
    const products = await this.prisma.product.findMany({ select: { papers: true } });
    return rows.map((m) => ({ ...materialDto(m), usedBy: products.filter((p) => p.papers.includes(m.name)).length }));
  }

  @Post("materials")
  async createMaterial(@Ctx() ctx: AuthContext, @Body() body: unknown, @ClientIp() ip: string) {
    const d = parse(materialSchema, body);
    if (await this.prisma.material.findUnique({ where: { name: d.name } })) {
      throw new ConflictException({ statusCode: 409, message: "That material already exists.", fields: { name: "Already used." } });
    }
    const m = await this.prisma.material.create({ data: { name: d.name, surcharge: withCurrency(d.surcharge), active: d.active, sortOrder: d.sortOrder ?? 0 } });
    await this.audit.log(ctx, "material.create", "Material", m.id, { name: m.name }, ip);
    return materialDto(m);
  }

  @Patch("materials/:id")
  async updateMaterial(@Ctx() ctx: AuthContext, @Param("id") id: string, @Body() body: unknown, @ClientIp() ip: string) {
    const d = parse(materialSchema, body);
    const existing = await this.prisma.material.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException();
    if (d.name !== existing.name) {
      if (await this.prisma.material.findUnique({ where: { name: d.name } })) {
        throw new ConflictException({ statusCode: 409, message: "That material already exists.", fields: { name: "Already used." } });
      }
      // Card types and paid orders refer to a stock by its name, so a rename is not allowed once it is in use.
      const used = await this.prisma.product.count({ where: { papers: { has: existing.name } } });
      if (used > 0) throw new ConflictException({ statusCode: 409, message: "This material is used by a card type, so its name cannot change. Add a new one instead.", fields: { name: "In use." } });
    }
    const m = await this.prisma.material.update({
      where: { id },
      data: { name: d.name, surcharge: withCurrency(d.surcharge), active: d.active, sortOrder: d.sortOrder ?? existing.sortOrder },
    });
    await this.audit.log(ctx, "material.update", "Material", id, { name: m.name, active: m.active, surcharge: m.surcharge }, ip);
    return materialDto(m);
  }

  @Delete("materials/:id")
  @HttpCode(200)
  async removeMaterial(@Ctx() ctx: AuthContext, @Param("id") id: string, @ClientIp() ip: string) {
    const m = await this.prisma.material.findUnique({ where: { id } });
    if (!m) throw new NotFoundException();
    const used = await this.prisma.product.count({ where: { papers: { has: m.name } } });
    if (used > 0) throw new ConflictException("A card type uses this material. Turn it off instead of deleting it.");
    await this.prisma.material.delete({ where: { id } });
    await this.audit.log(ctx, "material.delete", "Material", id, { name: m.name }, ip);
    return { ok: true };
  }

  /* ---------- production settings ---------- */

  @Get("production-settings")
  settings() {
    return loadProductionSettings(this.prisma);
  }

  @Put("production-settings")
  async saveSettings(@Ctx() ctx: AuthContext, @Body() body: unknown, @ClientIp() ip: string) {
    const d = parse(settingsSchema, body);
    await this.prisma.productionSetting.upsert({
      where: { id: "main" },
      update: { premiumEnabled: d.premiumEnabled, premiumFee: withCurrency(d.premiumFee), generalDays: d.generalDays, premiumDays: d.premiumDays },
      create: { id: "main", premiumEnabled: d.premiumEnabled, premiumFee: withCurrency(d.premiumFee), generalDays: d.generalDays, premiumDays: d.premiumDays },
    });
    await this.audit.log(ctx, "production_settings.update", "ProductionSetting", "main", { premiumEnabled: d.premiumEnabled, premiumFee: d.premiumFee, generalDays: d.generalDays, premiumDays: d.premiumDays }, ip);
    return loadProductionSettings(this.prisma);
  }

  /* ---------- audit history ---------- */

  @Get("audit")
  async auditLog(@Query("limit") limit?: string, @Query("entity") entity?: string) {
    const take = Math.min(300, Math.max(10, Number(limit) || 100));
    const rows = await this.prisma.auditLog.findMany({ where: entity ? { entity } : {}, orderBy: { createdAt: "desc" }, take });
    return rows.map((r) => ({ id: r.id, at: r.createdAt, actor: r.actorEmail, action: r.action, entity: r.entity, entityId: r.entityId, meta: r.meta }));
  }
}
