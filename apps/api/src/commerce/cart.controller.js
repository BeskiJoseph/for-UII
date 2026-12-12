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
import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Inject, NotFoundException, Param, Patch, Post, Query, } from "@nestjs/common";
import { z } from "zod";
import { Auth, Ctx } from "../common/auth.decorator.js";
import { parse } from "../common/zod.js";
import { productDto } from "../catalogue/serializers.js";
import { priceItems, priceItemsStrict } from "./unit-price.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { quote } from "../pricing/pricing.js";
const marketSchema = z.enum(["IN", "CA"]);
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
let CartController = class CartController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async get(ctx, m, region) {
        const market = (marketSchema.safeParse(m).data ?? "IN");
        const items = await this.prisma.cartItem.findMany({
            where: { userId: ctx.user.id },
            orderBy: { createdAt: "asc" },
            include: { product: true, design: { include: { layout: true } } },
        });
        const priced = await priceItems(this.prisma, market, items);
        const lines = items.map((i, idx) => ({ unitAmount: priced[idx].unit, quantity: i.quantity }));
        return {
            items: items.map((i, idx) => ({
                id: i.id,
                designId: i.designId,
                product: productDto(i.product),
                paper: i.paper,
                finish: i.finish,
                tier: i.tier,
                unit: { base: priced[idx].base, paper: priced[idx].paper, premium: priced[idx].premium, total: priced[idx].unit },
                problem: priced[idx].problem,
                quantity: i.quantity,
                previewPanel: i.product.panels.includes("front") ? "front" : i.product.panels[0],
                lineTotal: quote(market, [lines[idx]]).lines[0].net,
            })),
            quote: quote(market, lines, region),
        };
    }
    async add(ctx, body) {
        const dto = parse(addSchema, body);
        const design = await this.prisma.design.findFirst({
            where: { id: dto.designId, userId: ctx.user.id },
            include: { product: true, layout: true },
        });
        if (!design)
            throw new NotFoundException("Design not found.");
        const p = design.product;
        if (!p.enabled)
            throw new BadRequestException("That card is not available right now.");
        if (!p.finishes.includes(dto.finish))
            throw new BadRequestException("Choose a finish that this card offers.");
        await priceItemsStrict(this.prisma, "IN", [{ paper: dto.paper, tier: dto.tier, product: p, design }]);
        const files = design.panelFiles;
        if (!p.panels.every((id) => files[id])) {
            throw new BadRequestException("The proof for this design is incomplete. Open the design and review it again.");
        }
        const item = await this.prisma.cartItem.create({
            data: { userId: ctx.user.id, productId: p.id, designId: design.id, paper: dto.paper, finish: dto.finish, tier: dto.tier, quantity: dto.quantity },
        });
        return { id: item.id };
    }
    async setQty(ctx, id, body) {
        const dto = parse(updateSchema, body);
        const item = await this.prisma.cartItem.findFirst({
            where: { id, userId: ctx.user.id },
            include: { product: true, design: { include: { layout: true } } },
        });
        if (!item)
            throw new NotFoundException();
        const paper = dto.paper ?? item.paper;
        const tier = dto.tier ?? item.tier;
        if (dto.paper || dto.tier)
            await priceItemsStrict(this.prisma, "IN", [{ paper, tier, product: item.product, design: item.design }]);
        await this.prisma.cartItem.update({ where: { id }, data: { quantity: dto.quantity ?? item.quantity, paper, tier } });
        return { ok: true };
    }
    async remove(ctx, id) {
        await this.prisma.cartItem.deleteMany({ where: { id, userId: ctx.user.id } });
        return { ok: true };
    }
};
__decorate([
    Get(),
    __param(0, Ctx()),
    __param(1, Query("market")),
    __param(2, Query("region")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], CartController.prototype, "get", null);
__decorate([
    Post(),
    __param(0, Ctx()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], CartController.prototype, "add", null);
__decorate([
    Patch(":id"),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], CartController.prototype, "setQty", null);
__decorate([
    Delete(":id"),
    HttpCode(200),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], CartController.prototype, "remove", null);
CartController = __decorate([
    Controller("cart"),
    Auth({ audience: "shop", roles: ["CUSTOMER"] }),
    __param(0, Inject(PrismaService)),
    __metadata("design:paramtypes", [PrismaService])
], CartController);
export { CartController };
//# sourceMappingURL=cart.controller.js.map