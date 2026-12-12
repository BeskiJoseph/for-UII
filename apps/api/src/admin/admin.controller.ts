import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { hashPassword } from "../auth/password.js";
import { Auth, ClientIp, Ctx } from "../common/auth.decorator.js";
import type { AuthContext } from "../common/auth.types.js";
import { AuditService } from "../common/audit.service.js";
import { SessionService } from "../common/session.service.js";
import { parse } from "../common/zod.js";
import { orderNumber } from "../commerce/order-number.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { RefundsService } from "../payments/refunds.service.js";
import { STAFF_ROLES, isStaffRole } from "@magicalmails/configuration";

const STAFF_ROLE_VALUES = STAFF_ROLES as unknown as [string, ...string[]];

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
@Controller("admin")
@Auth({ audience: "staff", roles: ["ADMIN"] })
export class AdminController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(RefundsService) private readonly refunds: RefundsService,
  ) {}

  @Get("stats")
  async stats() {
    const [orders, jobs, customers, revenue, unassignedJobs, designsLive, awaiting, staffTotal, staffActive, noTwoStep, invited] =
      await Promise.all([
        this.prisma.order.groupBy({ by: ["status"], _count: true }),
        this.prisma.productionJob.groupBy({ by: ["status"], _count: true }),
        this.prisma.user.count({ where: { role: "CUSTOMER" } }),
        this.prisma.order.groupBy({ by: ["currency"], where: { status: { in: ["PAID", "IN_PRODUCTION", "SHIPPED"] } }, _sum: { total: true } }),
        this.prisma.productionJob.count({ where: { status: "QUEUED", assigneeId: null } }),
        this.prisma.layout.count({ where: { status: "PUBLISHED" } }),
        this.prisma.layout.count({ where: { status: "SUBMITTED" } }),
        this.prisma.user.count({ where: { role: { in: STAFF_ROLES as unknown as never[] } } }),
        this.prisma.user.count({ where: { role: { in: STAFF_ROLES as unknown as never[] }, active: true } }),
        this.prisma.user.count({ where: { role: { in: STAFF_ROLES as unknown as never[] }, active: true, mfaEnabled: false, mustChangePassword: false } }),
        this.prisma.user.count({ where: { role: { in: STAFF_ROLES as unknown as never[] }, active: true, mustChangePassword: true } }),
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

  @Get("orders")
  async orders(@Query("status") status?: string, @Query("q") q?: string) {
    const num = q ? Number(q.replace(/\D/g, "")) - 1000 : NaN;
    const rows = await this.prisma.order.findMany({
      where: {
        ...(status && ["PENDING_PAYMENT", "PAID", "IN_PRODUCTION", "SHIPPED", "CANCELLED"].includes(status) ? { status: status as never } : {}),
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

  @Get("orders/:id")
  async order(@Param("id") id: string) {
    const o = await this.prisma.order.findUnique({
      where: { id },
      include: { items: { include: { job: { include: { assignee: { select: { name: true } } } } } }, payments: true, user: { select: { name: true, email: true } } },
    });
    if (!o) throw new NotFoundException();
    const refunds = await this.prisma.refund.findMany({ where: { orderId: id }, orderBy: { createdAt: "desc" } });
    const refunded = refunds.filter((r) => r.status === "PROCESSED").reduce((n, r) => n + r.amount, 0);
    return {
      id: o.id, number: orderNumber(o.number), status: o.status, market: o.market, currency: o.currency,
      subtotal: o.subtotal, discount: o.discount, shipping: o.shipping, tax: o.tax, taxInclusive: o.taxInclusive, total: o.total,
      address: o.address, customer: o.user, createdAt: o.createdAt, paidAt: o.paidAt,
      payments: o.payments.map((p) => ({
        provider: p.provider, status: p.status, amount: p.amount, createdAt: p.createdAt,
        livemode: p.livemode, method: p.method, providerOrderId: p.providerOrderId, providerPaymentId: p.providerPaymentId,
        failureReason: p.failureReason,
      })),
      // Only refunds the provider has confirmed count as money returned; REQUESTED ones are still in flight.
      refunded,
      refundPending: refunds.filter((r) => r.status === "REQUESTED").reduce((n, r) => n + r.amount, 0),
      refunds: refunds.map((r) => ({ id: r.id, amount: r.amount, currency: r.currency, reason: r.reason, status: r.status, source: r.source, failureReason: r.failureReason, createdAt: r.createdAt })),
      items: o.items.map((i) => ({
        id: i.id, designId: i.designId, product: i.productSnapshot, paper: i.paper, finish: i.finish,
        quantity: i.quantity, lineAmount: i.lineAmount,
        job: i.job ? { id: i.job.id, status: i.job.status, assignee: i.job.assignee?.name ?? null, trackingNo: i.job.trackingNo, carrier: i.job.carrier } : null,
      })),
    };
  }

  /**
   * Refund an order, in full or in part. The amount is reserved under the order lock and capped at what is still
   * refundable; Razorpay then moves the money. A refund is only reported as processed once Razorpay confirms it.
   * `idempotencyKey` (any unique string you generate once per intended refund) makes retries safe.
   */
  @Post("orders/:id/refund")
  @HttpCode(201)
  async refund(@Ctx() ctx: AuthContext, @Param("id") id: string, @Body() body: unknown, @ClientIp() ip: string) {
    const dto = parse(
      z.object({
        amount: z.coerce.number().int().positive(),
        reason: z.string().trim().min(3).max(500),
        idempotencyKey: z.string().trim().min(8).max(100).regex(/^[A-Za-z0-9._:-]+$/, "Use letters, numbers and . _ : - only."),
      }),
      body,
    );
    const { refund, replay } = await this.refunds.requestRefund({
      orderId: id,
      amount: dto.amount,
      reason: dto.reason,
      idempotencyKey: `admin:${dto.idempotencyKey}`,
      requesterId: ctx.user.id,
      source: "admin",
      actor: ctx,
      ip,
    });
    return {
      id: refund.id,
      amount: refund.amount,
      status: refund.status,
      // REQUESTED = sent/queued, the provider has not confirmed that money has moved yet.
      moneyReturned: refund.status === "PROCESSED",
      replay,
    };
  }


  @Get("users")
  async users(@Query("role") role?: string) {
    const rows = await this.prisma.user.findMany({
      where: role === "CUSTOMER" || isStaffRole(role ?? "") ? { role: role as never } : { role: { in: STAFF_ROLES as unknown as never[] } },
      orderBy: { createdAt: "asc" },
      take: 1000,
    });
    return rows.map((u) => ({
      id: u.id, name: u.name, email: u.email, role: u.role, active: u.active,
      mfaEnabled: u.mfaEnabled, mustChangePassword: u.mustChangePassword, createdAt: u.createdAt,
    }));
  }

  @Post("users")
  async createUser(@Ctx() ctx: AuthContext, @Body() body: unknown, @ClientIp() ip: string) {
    const dto = parse(newUserSchema, body);
    if (await this.prisma.user.findUnique({ where: { email: dto.email } })) {
      throw new ConflictException({ statusCode: 409, message: "That email is already registered.", fields: { email: "Already registered." } });
    }
    const pw = tempPassword();
    const u = await this.prisma.user.create({
      data: { name: dto.name, email: dto.email, role: dto.role as never, passwordHash: await hashPassword(pw, dto.role), mustChangePassword: true },
    });
    await this.audit.log(ctx, "user.create", "User", u.id, { role: u.role }, ip);
    // Shown once. It is never stored in readable form.
    return { id: u.id, email: u.email, temporaryPassword: pw };
  }

  @Patch("users/:id")
  async patchUser(@Ctx() ctx: AuthContext, @Param("id") id: string, @Body() body: unknown, @ClientIp() ip: string) {
    const dto = parse(patchUserSchema, body);
    const u = await this.prisma.user.findUnique({ where: { id } });
    if (!u || u.role === "CUSTOMER") throw new NotFoundException();

    // You cannot change your own role or disable yourself.
    if (u.id === ctx.user.id && (dto.role !== undefined || dto.active === false)) {
      throw new BadRequestException("You cannot change your own role or active status.");
    }
    // Keep at least one active admin.
    const losingAdmin = u.role === "ADMIN" && ((dto.active === false) || (dto.role !== undefined && dto.role !== "ADMIN"));
    if (losingAdmin) {
      const others = await this.prisma.user.count({ where: { role: "ADMIN", active: true, NOT: { id } } });
      if (others === 0) throw new BadRequestException("There must be at least one active admin.");
    }

    const data: Record<string, unknown> = {};
    if (dto.active !== undefined) data.active = dto.active;
    if (dto.role !== undefined) data.role = dto.role;

    await this.prisma.user.update({ where: { id }, data });
    // A role change or deactivation invalidates existing sessions so it takes effect immediately.
    if (dto.role !== undefined || dto.active === false) await this.sessions.destroyAllForUser(id);
    await this.audit.log(ctx, "user.update", "User", id, data, ip);
    return { ok: true };
  }

  @Post("users/:id/reset-password")
  @HttpCode(200)
  async resetPassword(@Ctx() ctx: AuthContext, @Param("id") id: string, @ClientIp() ip: string) {
    const u = await this.prisma.user.findUnique({ where: { id } });
    if (!u || u.role === "CUSTOMER") throw new NotFoundException();
    const pw = tempPassword();
    await this.prisma.user.update({ where: { id }, data: { passwordHash: await hashPassword(pw, u.role), mustChangePassword: true, failedLogins: 0, lockedUntil: null } });
    await this.sessions.destroyAllForUser(id);
    await this.audit.log(ctx, "user.reset_password", "User", id, undefined, ip);
    return { temporaryPassword: pw };
  }

  @Post("users/:id/reset-mfa")
  @HttpCode(200)
  async resetMfa(@Ctx() ctx: AuthContext, @Param("id") id: string, @ClientIp() ip: string) {
    const u = await this.prisma.user.findUnique({ where: { id } });
    if (!u || u.role === "CUSTOMER") throw new NotFoundException();
    await this.prisma.user.update({ where: { id }, data: { mfaEnabled: false, mfaSecret: null } });
    await this.sessions.destroyAllForUser(id);
    await this.audit.log(ctx, "user.reset_mfa", "User", id, undefined, ip);
    return { ok: true };
  }

  @Get("staff-list")
  async staffList() {
    return this.prisma.user.findMany({ where: { role: { in: STAFF_ROLES as unknown as never[] }, active: true }, select: { id: true, name: true, role: true } });
  }
}
