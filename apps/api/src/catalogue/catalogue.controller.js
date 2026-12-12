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
import { BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, Inject, NotFoundException, Param, Patch, Post, } from "@nestjs/common";
import { z } from "zod";
import { Auth, ClientIp, Ctx } from "../common/auth.decorator.js";
import { AuditService } from "../common/audit.service.js";
import { parse } from "../common/zod.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { productDto } from "./serializers.js";
const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes.").min(2).max(60);
const mm = z.coerce.number().min(20, "At least 20 mm.").max(1000, "At most 1000 mm.");
const price = z.object({ amount: z.coerce.number().int().min(0).max(10_000_00) });
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #FBF7F1.");
const PANEL_IDS = ["front", "back", "outside-back", "inside-left", "inside-right"];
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
    prices: z.object({ IN: price, CA: price }),
    enabled: z.boolean(),
    allowDownload: z.boolean().optional(),
    disabledReason: z.string().trim().max(200).nullable().optional(),
    sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
});
function withCurrency(p) {
    return { IN: { ...p.IN, currency: "INR" }, CA: { ...p.CA, currency: "CAD" } };
}
/** Public catalogue (cached by the storefront). */
let CatalogueController = class CatalogueController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async products() {
        const rows = await this.prisma.product.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
        return rows.map(productDto);
    }
    async product(s) {
        const p = await this.prisma.product.findUnique({ where: { slug: s } });
        if (!p)
            throw new NotFoundException("Card not found.");
        return productDto(p);
    }
};
__decorate([
    Get("products"),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], CatalogueController.prototype, "products", null);
__decorate([
    Get("products/:slug"),
    __param(0, Param("slug")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CatalogueController.prototype, "product", null);
CatalogueController = __decorate([
    Controller(),
    __param(0, Inject(PrismaService)),
    __metadata("design:paramtypes", [PrismaService])
], CatalogueController);
export { CatalogueController };
/** Catalogue management: admin only. */
let AdminCatalogueController = class AdminCatalogueController {
    prisma;
    audit;
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    async list() {
        return (await this.prisma.product.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] })).map(productDto);
    }
    async create(ctx, body, ip) {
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
    async update(ctx, id, body, ip) {
        const d = parse(productSchema, body);
        this.checkFold(d);
        const existing = await this.prisma.product.findUnique({ where: { id } });
        if (!existing)
            throw new NotFoundException();
        await this.checkPapers(d.papers, existing.papers);
        const clash = await this.prisma.product.findFirst({ where: { slug: d.slug, NOT: { id } } });
        if (clash)
            throw new ConflictException({ statusCode: 409, message: "That address (slug) is already used.", fields: { slug: "Already used." } });
        const p = await this.prisma.product.update({ where: { id }, data: this.data(d) });
        await this.audit.log(ctx, "product.update", "Product", p.id, { slug: p.slug, enabled: p.enabled }, ip);
        return productDto(p);
    }
    async remove(ctx, id, ip) {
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
    async checkPapers(papers, alreadyOnCard) {
        const active = new Set((await this.prisma.material.findMany({ where: { active: true }, select: { name: true } })).map((m) => m.name));
        const bad = papers.filter((p) => !active.has(p) && !alreadyOnCard.includes(p));
        if (bad.length) {
            throw new BadRequestException({ statusCode: 400, message: `Choose papers from the materials list. Not available: ${bad.join(", ")}.`, fields: { papers: "Choose from the materials list." } });
        }
    }
    checkFold(d) {
        if ((d.foldedW == null) !== (d.foldedH == null)) {
            throw new BadRequestException({ statusCode: 400, message: "Enter both folded width and height, or neither.", fields: { foldedW: "Enter both or neither." } });
        }
    }
    data(d) {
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
};
__decorate([
    Get("products"),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminCatalogueController.prototype, "list", null);
__decorate([
    Post("products"),
    __param(0, Ctx()),
    __param(1, Body()),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String]),
    __metadata("design:returntype", Promise)
], AdminCatalogueController.prototype, "create", null);
__decorate([
    Patch("products/:id"),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, Body()),
    __param(3, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, String]),
    __metadata("design:returntype", Promise)
], AdminCatalogueController.prototype, "update", null);
__decorate([
    Delete("products/:id"),
    HttpCode(200),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], AdminCatalogueController.prototype, "remove", null);
AdminCatalogueController = __decorate([
    Controller("admin"),
    Auth({ audience: "staff", roles: ["ADMIN"] }),
    __param(0, Inject(PrismaService)),
    __param(1, Inject(AuditService)),
    __metadata("design:paramtypes", [PrismaService,
        AuditService])
], AdminCatalogueController);
export { AdminCatalogueController };
//# sourceMappingURL=catalogue.controller.js.map