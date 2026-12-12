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
import { BadRequestException, Body, ConflictException, Controller, Get, HttpCode, Inject, NotFoundException, Param, Patch, Post, Query, } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { hashPassword } from "../auth/password.js";
import { Auth, ClientIp, Ctx } from "../common/auth.decorator.js";
import { AuditService } from "../common/audit.service.js";
import { SessionService } from "../common/session.service.js";
import { parse } from "../common/zod.js";
import { orderNumber } from "../commerce/orders.controller.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { STAFF_ROLES, isStaffRole } from "@magicalmails/configuration";
const STAFF_ROLE_VALUES = STAFF_ROLES;
const newUserSchema = z.object({
    name: z.string().trim().min(2, "Enter a name.").max(100),
    email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
    role: z.enum(STAFF_ROLE_VALUES),
});
const patchUserSchema = z.object({
    active: z.boolean().optional(),
    role: z.enum(STAFF_ROLE_VALUES).optional(),
});
/** A readable one-time password. The person must change it at first sign-in. */
function tempPassword() {
    return randomBytes(12).toString("base64url") + "-9a";
}
/** The whole admin surface is for the owner (ADMIN) only. */
let AdminController = class AdminController {
    prisma;
    sessions;
    audit;
    constructor(prisma, sessions, audit) {
        this.prisma = prisma;
        this.sessions = sessions;
        this.audit = audit;
    }
    async stats() {
        const [orders, jobs, customers, revenue, unassignedJobs, designsLive, awaiting, staffTotal, staffActive, noTwoStep, invited] = await Promise.all([
            this.prisma.order.groupBy({ by: ["status"], _count: true }),
            this.prisma.productionJob.groupBy({ by: ["status"], _count: true }),
            this.prisma.user.count({ where: { role: "CUSTOMER" } }),
            this.prisma.order.groupBy({ by: ["currency"], where: { status: { in: ["PAID", "IN_PRODUCTION", "SHIPPED"] } }, _sum: { total: true } }),
            this.prisma.productionJob.count({ where: { status: "QUEUED", assigneeId: null } }),
            this.prisma.layout.count({ where: { status: "PUBLISHED" } }),
            this.prisma.layout.count({ where: { status: "SUBMITTED" } }),
            this.prisma.user.count({ where: { role: { in: STAFF_ROLES } } }),
            this.prisma.user.count({ where: { role: { in: STAFF_ROLES }, active: true } }),
            this.prisma.user.count({ where: { role: { in: STAFF_ROLES }, active: true, mfaEnabled: false, mustChangePassword: false } }),
            this.prisma.user.count({ where: { role: { in: STAFF_ROLES }, active: true, mustChangePassword: true } }),
        ]);
        return {
            orders: Object.fromEntries(orders.map((o) => [o.status, o._count])),
            jobs: Object.fromEntries(jobs.map((j) => [j.status, j._count])),
            customers,
            unassignedJobs,
            designs: { published: designsLive, awaitingApproval: awaiting },
            staff: { total: staffTotal, active: staffActive, withoutTwoStep: noTwoStep, invited },
            revenue: revenue.map((r) => ({ currency: r.currency, total: r._sum.total ?? 0 })),
        };
    }
    async orders(status, q) {
        const num = q ? Number(q.replace(/\D/g, "")) - 1000 : NaN;
        const rows = await this.prisma.order.findMany({
            where: {
                ...(status && ["PENDING_PAYMENT", "PAID", "IN_PRODUCTION", "SHIPPED", "CANCELLED"].includes(status) ? { status: status } : {}),
                ...(q ? { OR: [{ email: { contains: q, mode: "insensitive" } }, ...(Number.isFinite(num) && num > 0 ? [{ number: num }] : [])] } : {}),
            },
            orderBy: { createdAt: "desc" },
            take: 100,
            include: { items: { select: { quantity: true } } },
        });
        return rows.map((o) => ({
            id: o.id, number: orderNumber(o.number), status: o.status, email: o.email,
            total: o.total, currency: o.currency, createdAt: o.createdAt,
            itemCount: o.items.reduce((n, i) => n + i.quantity, 0),
        }));
    }
    async order(id) {
        const o = await this.prisma.order.findUnique({
            where: { id },
            include: { items: { include: { job: { include: { assignee: { select: { name: true } } } } } }, payments: true, user: { select: { name: true, email: true } } },
        });
        if (!o)
            throw new NotFoundException();
        const refunds = await this.prisma.refund.findMany({ where: { orderId: id }, orderBy: { createdAt: "desc" } });
        const refunded = refunds.filter((r) => r.status === "PROCESSED").reduce((n, r) => n + r.amount, 0);
        return {
            id: o.id, number: orderNumber(o.number), status: o.status, market: o.market, currency: o.currency,
            subtotal: o.subtotal, discount: o.discount, shipping: o.shipping, tax: o.tax, taxInclusive: o.taxInclusive, total: o.total,
            address: o.address, customer: o.user, createdAt: o.createdAt, paidAt: o.paidAt,
            payments: o.payments.map((p) => ({ provider: p.provider, status: p.status, amount: p.amount, createdAt: p.createdAt })),
            refunded,
            refunds: refunds.map((r) => ({ id: r.id, amount: r.amount, currency: r.currency, reason: r.reason, status: r.status, createdAt: r.createdAt })),
            items: o.items.map((i) => ({
                id: i.id, designId: i.designId, product: i.productSnapshot, paper: i.paper, finish: i.finish,
                quantity: i.quantity, lineAmount: i.lineAmount,
                job: i.job ? { id: i.job.id, status: i.job.status, assignee: i.job.assignee?.name ?? null, trackingNo: i.job.trackingNo, carrier: i.job.carrier } : null,
            })),
        };
    }
    /** Refund an order, in full or in part. The amount is capped at what has not already been refunded. */
    async refund(ctx, id, body, ip) {
        const dto = parse(z.object({ amount: z.coerce.number().int().positive(), reason: z.string().trim().min(3).max(500) }), body);
        // Atomic transaction guarantees serializability against concurrent refund requests (preventing double-refund TOCTOU)
        const refund = await this.prisma.$transaction(async (tx) => {
            const o = await tx.order.findUnique({ where: { id } });
            if (!o)
                throw new NotFoundException();
            if (!o.paidAt)
                throw new BadRequestException("This order has not been paid, so there is nothing to refund.");
            const existingRefunds = await tx.refund.findMany({ where: { orderId: id, status: "PROCESSED" } });
            const already = existingRefunds.reduce((n, r) => n + r.amount, 0);
            const remaining = o.total - already;
            if (dto.amount > remaining) {
                throw new BadRequestException({
                    statusCode: 400,
                    message: `You can refund at most ${remaining} (minor units).`,
                    fields: { amount: "More than the remaining amount." },
                });
            }
            return tx.refund.create({
                data: {
                    orderId: id,
                    amount: dto.amount,
                    currency: o.currency,
                    reason: dto.reason,
                    status: "PROCESSED",
                    requesterId: ctx.user.id,
                    processedAt: new Date(),
                },
            });
        });
        await this.audit.log(ctx, "order.refund", "Order", id, { amount: refund.amount, currency: refund.currency }, ip);
        return { id: refund.id, amount: refund.amount, status: refund.status };
    }
    async users(role) {
        const rows = await this.prisma.user.findMany({
            where: role === "CUSTOMER" || isStaffRole(role ?? "") ? { role: role } : { role: { in: STAFF_ROLES } },
            orderBy: { createdAt: "asc" },
            take: 1000,
        });
        return rows.map((u) => ({
            id: u.id, name: u.name, email: u.email, role: u.role, active: u.active,
            mfaEnabled: u.mfaEnabled, mustChangePassword: u.mustChangePassword, createdAt: u.createdAt,
        }));
    }
    async createUser(ctx, body, ip) {
        const dto = parse(newUserSchema, body);
        if (await this.prisma.user.findUnique({ where: { email: dto.email } })) {
            throw new ConflictException({ statusCode: 409, message: "That email is already registered.", fields: { email: "Already registered." } });
        }
        const pw = tempPassword();
        const u = await this.prisma.user.create({
            data: { name: dto.name, email: dto.email, role: dto.role, passwordHash: await hashPassword(pw, dto.role), mustChangePassword: true },
        });
        await this.audit.log(ctx, "user.create", "User", u.id, { role: u.role }, ip);
        // Shown once. It is never stored in readable form.
        return { id: u.id, email: u.email, temporaryPassword: pw };
    }
    async patchUser(ctx, id, body, ip) {
        const dto = parse(patchUserSchema, body);
        const u = await this.prisma.user.findUnique({ where: { id } });
        if (!u || u.role === "CUSTOMER")
            throw new NotFoundException();
        // You cannot change your own role or disable yourself.
        if (u.id === ctx.user.id && (dto.role !== undefined || dto.active === false)) {
            throw new BadRequestException("You cannot change your own role or active status.");
        }
        // Keep at least one active admin.
        const losingAdmin = u.role === "ADMIN" && ((dto.active === false) || (dto.role !== undefined && dto.role !== "ADMIN"));
        if (losingAdmin) {
            const others = await this.prisma.user.count({ where: { role: "ADMIN", active: true, NOT: { id } } });
            if (others === 0)
                throw new BadRequestException("There must be at least one active admin.");
        }
        const data = {};
        if (dto.active !== undefined)
            data.active = dto.active;
        if (dto.role !== undefined)
            data.role = dto.role;
        await this.prisma.user.update({ where: { id }, data });
        // A role change or deactivation invalidates existing sessions so it takes effect immediately.
        if (dto.role !== undefined || dto.active === false)
            await this.sessions.destroyAllForUser(id);
        await this.audit.log(ctx, "user.update", "User", id, data, ip);
        return { ok: true };
    }
    async resetPassword(ctx, id, ip) {
        const u = await this.prisma.user.findUnique({ where: { id } });
        if (!u || u.role === "CUSTOMER")
            throw new NotFoundException();
        const pw = tempPassword();
        await this.prisma.user.update({ where: { id }, data: { passwordHash: await hashPassword(pw, u.role), mustChangePassword: true, failedLogins: 0, lockedUntil: null } });
        await this.sessions.destroyAllForUser(id);
        await this.audit.log(ctx, "user.reset_password", "User", id, undefined, ip);
        return { temporaryPassword: pw };
    }
    async resetMfa(ctx, id, ip) {
        const u = await this.prisma.user.findUnique({ where: { id } });
        if (!u || u.role === "CUSTOMER")
            throw new NotFoundException();
        await this.prisma.user.update({ where: { id }, data: { mfaEnabled: false, mfaSecret: null } });
        await this.sessions.destroyAllForUser(id);
        await this.audit.log(ctx, "user.reset_mfa", "User", id, undefined, ip);
        return { ok: true };
    }
    async staffList() {
        return this.prisma.user.findMany({ where: { role: { in: STAFF_ROLES }, active: true }, select: { id: true, name: true, role: true } });
    }
};
__decorate([
    Get("stats"),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "stats", null);
__decorate([
    Get("orders"),
    __param(0, Query("status")),
    __param(1, Query("q")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "orders", null);
__decorate([
    Get("orders/:id"),
    __param(0, Param("id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "order", null);
__decorate([
    Post("orders/:id/refund"),
    HttpCode(201),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, Body()),
    __param(3, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "refund", null);
__decorate([
    Get("users"),
    __param(0, Query("role")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "users", null);
__decorate([
    Post("users"),
    __param(0, Ctx()),
    __param(1, Body()),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "createUser", null);
__decorate([
    Patch("users/:id"),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, Body()),
    __param(3, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "patchUser", null);
__decorate([
    Post("users/:id/reset-password"),
    HttpCode(200),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "resetPassword", null);
__decorate([
    Post("users/:id/reset-mfa"),
    HttpCode(200),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "resetMfa", null);
__decorate([
    Get("staff-list"),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "staffList", null);
AdminController = __decorate([
    Controller("admin"),
    Auth({ audience: "staff", roles: ["ADMIN"] }),
    __param(0, Inject(PrismaService)),
    __param(1, Inject(SessionService)),
    __param(2, Inject(AuditService)),
    __metadata("design:paramtypes", [PrismaService,
        SessionService,
        AuditService])
], AdminController);
export { AdminController };
//# sourceMappingURL=admin.controller.js.map