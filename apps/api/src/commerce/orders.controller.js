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
import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, HttpCode, Inject, NotFoundException, Param, Post, } from "@nestjs/common";
import { z } from "zod";
import { Auth, ClientIp, Ctx } from "../common/auth.decorator.js";
import { AuditService } from "../common/audit.service.js";
import { RateLimiter } from "../common/rate-limiter.service.js";
import { parse } from "../common/zod.js";
import { config } from "../config.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { loadProductionSettings } from "../catalogue/config.controller.js";
import { priceItemsStrict } from "./unit-price.js";
import { CA_TAX, POSTAL, quote } from "../pricing/pricing.js";
const IN_STATES = [
    "Andhra Pradesh", "Delhi", "Gujarat", "Karnataka", "Kerala", "Maharashtra", "Tamil Nadu", "Telangana",
    "Uttar Pradesh", "West Bengal", "Other",
];
const checkoutSchema = z.object({
    market: z.enum(["IN", "CA"]),
    name: z.string().trim().min(2, "Enter the recipient's full name.").max(100),
    line1: z.string().trim().min(3, "Enter the street address.").max(120),
    line2: z.string().trim().max(120).optional().or(z.literal("")),
    city: z.string().trim().min(2, "Enter the city.").max(80),
    region: z.string().trim().min(1, "Choose a state or province.").max(60),
    postalCode: z.string().trim().min(3, "Enter the postal code.").max(10),
    phone: z.string().trim().max(20).optional().or(z.literal("")),
});
export const orderNumber = (n) => `PG-${1000 + n}`;
let OrdersController = class OrdersController {
    prisma;
    audit;
    limiter;
    constructor(prisma, audit, limiter) {
        this.prisma = prisma;
        this.audit = audit;
        this.limiter = limiter;
    }
    /** Turns the signed-in customer's cart into an order awaiting payment. Prices always come from the database. */
    async checkout(ctx, body, ip) {
        this.limiter.hit(`checkout-user:${ctx.user.id}`, 20, 10 * 60 * 1000);
        this.limiter.hit(`checkout-ip:${ip}`, 40, 10 * 60 * 1000);
        const dto = parse(checkoutSchema, body);
        const market = dto.market;
        const fields = {};
        if (!POSTAL[market].test(dto.postalCode)) {
            fields.postalCode = market === "IN" ? "Enter a 6-digit PIN code, for example 560001." : "Enter a postal code like M5V 2T6.";
        }
        if (market === "CA" && !CA_TAX[dto.region])
            fields.region = "Choose a province or territory.";
        if (market === "IN" && !IN_STATES.includes(dto.region))
            fields.region = "Choose a state.";
        if (Object.keys(fields).length) {
            throw new BadRequestException({ statusCode: 400, message: "Please check the highlighted fields.", fields });
        }
        const cart = await this.prisma.cartItem.findMany({
            where: { userId: ctx.user.id },
            include: { product: true, design: { include: { layout: true } } },
            orderBy: { createdAt: "asc" },
        });
        if (!cart.length)
            throw new BadRequestException("Your cart is empty.");
        for (const c of cart) {
            const files = c.design.panelFiles;
            if (!c.product.enabled)
                throw new ConflictException(`${c.product.name} is no longer available. Remove it from your cart.`);
            if (!c.product.panels.every((id) => files[id]))
                throw new ConflictException(`The proof for ${c.product.name} is incomplete.`);
        }
        const unit = await priceItemsStrict(this.prisma, market, cart);
        const lines = cart.map((c, i) => ({ unitAmount: unit[i].unit, quantity: c.quantity }));
        const q = quote(market, lines, market === "CA" ? dto.region : undefined);
        const order = await this.prisma.order.create({
            data: {
                userId: ctx.user.id,
                market,
                currency: q.currency,
                subtotal: q.subtotal,
                discount: q.discount,
                shipping: q.shipping,
                tax: q.tax,
                total: q.total,
                taxInclusive: q.taxInclusive,
                email: ctx.user.email,
                address: {
                    name: dto.name, line1: dto.line1, line2: dto.line2 || null, city: dto.city,
                    region: dto.region, postalCode: dto.postalCode.toUpperCase(), country: market === "IN" ? "India" : "Canada",
                    phone: dto.phone || null,
                },
                items: {
                    create: cart.map((c, i) => ({
                        designId: c.designId,
                        paper: c.paper,
                        finish: c.finish,
                        tier: c.tier,
                        quantity: c.quantity,
                        unitAmount: lines[i].unitAmount,
                        priceBreakdown: { base: unit[i].base, paper: unit[i].paper, premium: unit[i].premium },
                        lineAmount: q.lines[i].net,
                        productSnapshot: {
                            id: c.product.id, slug: c.product.slug, name: c.product.name,
                            flatMm: { w: c.product.flatW, h: c.product.flatH },
                            foldedMm: c.product.foldedW ? { w: c.product.foldedW, h: c.product.foldedH } : null,
                            panels: c.product.panels, bleedMm: c.product.bleedMm, allowDownload: c.product.allowDownload,
                        },
                    })),
                },
            },
        });
        await this.audit.log(ctx, "order.create", "Order", order.id, { total: order.total, currency: order.currency }, ip);
        return {
            id: order.id,
            number: orderNumber(order.number),
            total: order.total,
            currency: order.currency,
            payment: { mode: config.PAYMENTS_MODE },
        };
    }
    /**
     * DEVELOPMENT ONLY. Marks an order as paid without contacting a payment provider.
     * It is refused when PAYMENTS_MODE is not "test", and the API will not start in production with it on.
     */
    async payTest(ctx, id, ip) {
        if (config.PAYMENTS_MODE !== "test")
            throw new ForbiddenException("Test payments are turned off.");
        this.limiter.hit(`pay-test-user:${ctx.user.id}`, 15, 10 * 60 * 1000);
        this.limiter.hit(`pay-test-ip:${ip}`, 30, 10 * 60 * 1000);
        const order = await this.prisma.order.findFirst({ where: { id, userId: ctx.user.id }, include: { items: true } });
        if (!order)
            throw new NotFoundException();
        if (order.status !== "PENDING_PAYMENT")
            throw new ConflictException("This order is already paid or closed.");
        const settings = await loadProductionSettings(this.prisma);
        const dayMs = 24 * 60 * 60 * 1000;
        await this.prisma.$transaction(async (tx) => {
            await tx.payment.create({
                data: { orderId: order.id, provider: "test", providerRef: `test_${order.id.slice(0, 8)}`, status: "succeeded", amount: order.total, currency: order.currency },
            });
            // Guarded: if two requests race, only the first can mark it paid.
            const flipped = await tx.order.updateMany({ where: { id: order.id, status: "PENDING_PAYMENT" }, data: { status: "PAID", paidAt: new Date() } });
            if (flipped.count === 0)
                throw new ConflictException("This order is already paid or closed.");
            for (const item of order.items) {
                await tx.productionJob.create({ data: { orderItemId: item.id, tier: item.tier, dueAt: new Date(Date.now() + (item.tier === "PREMIUM" ? settings.premiumDays : settings.generalDays) * dayMs) } });
            }
            await tx.cartItem.deleteMany({ where: { userId: ctx.user.id } });
        });
        await this.audit.log(ctx, "order.paid_test", "Order", order.id, undefined, ip);
        return { ok: true };
    }
    async mine(ctx) {
        const rows = await this.prisma.order.findMany({
            where: { userId: ctx.user.id },
            orderBy: { createdAt: "desc" },
            take: 50,
            include: { items: { include: { design: { select: { id: true } } } } },
        });
        return rows.map((o) => ({
            id: o.id,
            number: orderNumber(o.number),
            status: o.status,
            total: o.total,
            currency: o.currency,
            createdAt: o.createdAt,
            itemCount: o.items.reduce((n, i) => n + i.quantity, 0),
        }));
    }
    async one(ctx, id) {
        const o = await this.prisma.order.findFirst({
            where: { id, userId: ctx.user.id },
            include: { items: { include: { job: true } }, payments: true },
        });
        if (!o)
            throw new NotFoundException();
        return {
            id: o.id,
            number: orderNumber(o.number),
            status: o.status,
            market: o.market,
            currency: o.currency,
            subtotal: o.subtotal,
            discount: o.discount,
            shipping: o.shipping,
            tax: o.tax,
            taxInclusive: o.taxInclusive,
            total: o.total,
            address: o.address,
            createdAt: o.createdAt,
            paidAt: o.paidAt,
            items: o.items.map((i) => ({
                id: i.id,
                designId: i.designId,
                product: i.productSnapshot,
                paper: i.paper,
                finish: i.finish,
                tier: i.tier,
                priceBreakdown: i.priceBreakdown,
                quantity: i.quantity,
                lineAmount: i.lineAmount,
                production: i.job
                    ? { status: i.job.status, carrier: i.job.carrier, trackingNo: i.job.trackingNo, shippedAt: i.job.shippedAt }
                    : null,
            })),
        };
    }
};
__decorate([
    Post("checkout"),
    Auth({ audience: "shop", roles: ["CUSTOMER"] }),
    __param(0, Ctx()),
    __param(1, Body()),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "checkout", null);
__decorate([
    Post("orders/:id/pay-test"),
    HttpCode(200),
    Auth({ audience: "shop", roles: ["CUSTOMER"] }),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "payTest", null);
__decorate([
    Get("me/orders"),
    Auth({ audience: "shop", roles: ["CUSTOMER"] }),
    __param(0, Ctx()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "mine", null);
__decorate([
    Get("me/orders/:id"),
    Auth({ audience: "shop", roles: ["CUSTOMER"] }),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "one", null);
OrdersController = __decorate([
    Controller(),
    __param(0, Inject(PrismaService)),
    __param(1, Inject(AuditService)),
    __param(2, Inject(RateLimiter)),
    __metadata("design:paramtypes", [PrismaService,
        AuditService,
        RateLimiter])
], OrdersController);
export { OrdersController };
//# sourceMappingURL=orders.controller.js.map