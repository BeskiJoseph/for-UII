var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { Body, ConflictException, Controller, Delete, Get, HttpCode, Inject, NotFoundException, Param, Patch, Post, Put, Query, } from "@nestjs/common";
import { z } from "zod";
import { Auth, ClientIp, Ctx } from "../common/auth.decorator.js";
import { AuditService } from "../common/audit.service.js";
import { parse } from "../common/zod.js";
import { PrismaService } from "../prisma/prisma.service.js";
/** Extra price in minor units for each market (paise, cents). */
const money = z.object({ amount: z.coerce.number().int().min(0).max(10_000_00) });
const marketMoney = z.object({ IN: money, CA: money });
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
const withCurrency = (m) => ({
    IN: { amount: m.IN.amount, currency: "INR" },
    CA: { amount: m.CA.amount, currency: "CAD" },
});
const materialDto = (m) => ({
    id: m.id, name: m.name, surcharge: m.surcharge, active: m.active, sortOrder: m.sortOrder,
});
const DEFAULT_FEE = { IN: { amount: 0, currency: "INR" }, CA: { amount: 0, currency: "CAD" } };
/** Reads the one settings row, creating it with safe defaults the first time. */
export async function loadProductionSettings(prisma) {
    const row = await prisma.productionSetting.upsert({ where: { id: "main" }, update: {}, create: { id: "main", premiumFee: DEFAULT_FEE } });
    return {
        premiumEnabled: row.premiumEnabled,
        premiumFee: row.premiumFee,
        generalDays: row.generalDays,
        premiumDays: row.premiumDays,
    };
}
/** Public: what a customer can choose at checkout for production speed. No internal fields. */
let ProductionOptionsController = class ProductionOptionsController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async options() {
        const s = await loadProductionSettings(this.prisma);
        const materials = await this.prisma.material.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
        return {
            materials: materials.map((m) => ({ name: m.name, surcharge: m.surcharge })),
            general: { days: s.generalDays },
            premium: s.premiumEnabled ? { days: s.premiumDays, fee: s.premiumFee } : null,
        };
    }
};
__decorate([
    Get("production-options"),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], ProductionOptionsController.prototype, "options", null);
ProductionOptionsController = __decorate([
    Controller(),
    __param(0, Inject(PrismaService)),
    __metadata("design:paramtypes", [PrismaService])
], ProductionOptionsController);
export { ProductionOptionsController };
/** Admin: paper materials and production settings. */
let AdminConfigController = class AdminConfigController {
    prisma;
    audit;
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    /* ---------- materials ---------- */
    async materials() {
        const rows = await this.prisma.material.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
        const products = await this.prisma.product.findMany({ select: { papers: true } });
        return rows.map((m) => ({ ...materialDto(m), usedBy: products.filter((p) => p.papers.includes(m.name)).length }));
    }
    async createMaterial(ctx, body, ip) {
        const d = parse(materialSchema, body);
        if (await this.prisma.material.findUnique({ where: { name: d.name } })) {
            throw new ConflictException({ statusCode: 409, message: "That material already exists.", fields: { name: "Already used." } });
        }
        const m = await this.prisma.material.create({ data: { name: d.name, surcharge: withCurrency(d.surcharge), active: d.active, sortOrder: d.sortOrder ?? 0 } });
        await this.audit.log(ctx, "material.create", "Material", m.id, { name: m.name }, ip);
        return materialDto(m);
    }
    async updateMaterial(ctx, id, body, ip) {
        const d = parse(materialSchema, body);
        const existing = await this.prisma.material.findUnique({ where: { id } });
        if (!existing)
            throw new NotFoundException();
        if (d.name !== existing.name) {
            if (await this.prisma.material.findUnique({ where: { name: d.name } })) {
                throw new ConflictException({ statusCode: 409, message: "That material already exists.", fields: { name: "Already used." } });
            }
            // Card types and paid orders refer to a stock by its name, so a rename is not allowed once it is in use.
            const used = await this.prisma.product.count({ where: { papers: { has: existing.name } } });
            if (used > 0)
                throw new ConflictException({ statusCode: 409, message: "This material is used by a card type, so its name cannot change. Add a new one instead.", fields: { name: "In use." } });
        }
        const m = await this.prisma.material.update({
            where: { id },
            data: { name: d.name, surcharge: withCurrency(d.surcharge), active: d.active, sortOrder: d.sortOrder ?? existing.sortOrder },
        });
        await this.audit.log(ctx, "material.update", "Material", id, { name: m.name, active: m.active, surcharge: m.surcharge }, ip);
        return materialDto(m);
    }
    async removeMaterial(ctx, id, ip) {
        const m = await this.prisma.material.findUnique({ where: { id } });
        if (!m)
            throw new NotFoundException();
        const used = await this.prisma.product.count({ where: { papers: { has: m.name } } });
        if (used > 0)
            throw new ConflictException("A card type uses this material. Turn it off instead of deleting it.");
        await this.prisma.material.delete({ where: { id } });
        await this.audit.log(ctx, "material.delete", "Material", id, { name: m.name }, ip);
        return { ok: true };
    }
    /* ---------- production settings ---------- */
    settings() {
        return loadProductionSettings(this.prisma);
    }
    async saveSettings(ctx, body, ip) {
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
    async auditLog(limit, entity) {
        const take = Math.min(300, Math.max(10, Number(limit) || 100));
        const rows = await this.prisma.auditLog.findMany({ where: entity ? { entity } : {}, orderBy: { createdAt: "desc" }, take });
        return rows.map((r) => ({ id: r.id, at: r.createdAt, actor: r.actorEmail, action: r.action, entity: r.entity, entityId: r.entityId, meta: r.meta }));
    }
};
__decorate([
    Get("materials"),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminConfigController.prototype, "materials", null);
__decorate([
    Post("materials"),
    __param(0, Ctx()),
    __param(1, Body()),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String]),
    __metadata("design:returntype", Promise)
], AdminConfigController.prototype, "createMaterial", null);
__decorate([
    Patch("materials/:id"),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, Body()),
    __param(3, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, String]),
    __metadata("design:returntype", Promise)
], AdminConfigController.prototype, "updateMaterial", null);
__decorate([
    Delete("materials/:id"),
    HttpCode(200),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], AdminConfigController.prototype, "removeMaterial", null);
__decorate([
    Get("production-settings"),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminConfigController.prototype, "settings", null);
__decorate([
    Put("production-settings"),
    __param(0, Ctx()),
    __param(1, Body()),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String]),
    __metadata("design:returntype", Promise)
], AdminConfigController.prototype, "saveSettings", null);
__decorate([
    Get("audit"),
    __param(0, Query("limit")),
    __param(1, Query("entity")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], AdminConfigController.prototype, "auditLog", null);
AdminConfigController = __decorate([
    Controller("admin"),
    Auth({ audience: "staff", roles: ["ADMIN"] }),
    __param(0, Inject(PrismaService)),
    __param(1, Inject(AuditService)),
    __metadata("design:paramtypes", [PrismaService,
        AuditService])
], AdminConfigController);
export { AdminConfigController };
//# sourceMappingURL=config.controller.js.map