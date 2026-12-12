import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import { z } from "zod";
import { Auth, ClientIp, Ctx } from "../common/auth.decorator.js";
import type { AuthContext } from "../common/auth.types.js";
import { AuditService } from "../common/audit.service.js";
import { RateLimiter } from "../common/rate-limiter.service.js";
import { parse } from "../common/zod.js";
import { config } from "../config.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { priceItemsStrict } from "./unit-price.js";
import { POSTAL_ANY, quote, type Market } from "../pricing/pricing.js";
import { orderNumber } from "./order-number.js";
import { isSuccessfulPayment, lockUser } from "../payments/order-lock.js";
import { getPaymentConfig } from "../payments/payment-config.js";
import { PaymentsService } from "../payments/payments.service.js";

export { orderNumber };

const checkoutSchema = z.object({
  // Single-currency shop: market is always "US". Kept optional for backward-compatible clients.
  market: z.literal("US").optional(),
  name: z.string().trim().min(2, "Enter the recipient's full name.").max(100),
  line1: z.string().trim().min(3, "Enter the street address.").max(120),
  line2: z.string().trim().max(120).optional().or(z.literal("")),
  city: z.string().trim().min(2, "Enter the city.").max(80),
  region: z.string().trim().min(1, "Enter the state, province or region.").max(80),
  postalCode: z.string().trim().min(3, "Enter the postal or ZIP code.").max(12),
  country: z.string().trim().min(2, "Enter the country.").max(60),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
});

@Controller()
export class OrdersController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(RateLimiter) private readonly limiter: RateLimiter,
    @Inject(PaymentsService) private readonly payments: PaymentsService,
  ) {}

  /** Turns the signed-in customer's cart into an order awaiting payment. Prices always come from the database. */
  @Post("checkout")
  @Auth({ audience: "shop", roles: ["CUSTOMER"] })
  async checkout(@Ctx() ctx: AuthContext, @Body() body: unknown, @ClientIp() ip: string) {
    this.limiter.hit(`checkout-user:${ctx.user.id}`, 20, 10 * 60 * 1000);
    this.limiter.hit(`checkout-ip:${ip}`, 40, 10 * 60 * 1000);
    const dto = parse(checkoutSchema, body);
    const market: Market = "US";

    const fields: Record<string, string> = {};
    if (!POSTAL_ANY.test(dto.postalCode)) {
      fields.postalCode = "Enter a valid postal or ZIP code.";
    }
    if (Object.keys(fields).length) {
      throw new BadRequestException({ statusCode: 400, message: "Please check the highlighted fields.", fields });
    }

    const cart = await this.prisma.cartItem.findMany({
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
    if (!cart.length) throw new BadRequestException("Your cart is empty.");

    for (const c of cart) {
      const files = c.design.panelFiles as Record<string, string>;
      if (!c.product.enabled) throw new ConflictException(`${c.product.name} is no longer available. Remove it from your cart.`);
      if (!c.product.finishes.includes(c.finish)) throw new ConflictException(`The finish "${c.finish}" is no longer available for ${c.product.name}.`);
      if (!c.product.panels.every((id) => files[id])) throw new ConflictException(`The proof for ${c.product.name} is incomplete.`);
    }

    const unit = await priceItemsStrict(this.prisma, market, cart);
    const lines = cart.map((c, i) => ({ unitAmount: unit[i]!.unit, quantity: c.quantity }));
    const q = quote(market, lines, dto.region);

    const address = {
      name: dto.name, line1: dto.line1, line2: dto.line2 || null, city: dto.city,
      region: dto.region, postalCode: dto.postalCode.toUpperCase(), country: dto.country,
      phone: dto.phone || null,
    };
    const itemRows = cart.map((c, i) => ({
      designId: c.designId,
      paper: c.paper,
      finish: c.finish,
      tier: c.tier,
      quantity: c.quantity,
      unitAmount: lines[i]!.unitAmount,
      priceBreakdown: { base: unit[i]!.base, paper: unit[i]!.paper, premium: unit[i]!.premium },
      lineAmount: q.lines[i]!.net,
      productSnapshot: {
        id: c.product.id, slug: c.product.slug, name: c.product.name,
        flatMm: { w: c.product.flatW, h: c.product.flatH },
        foldedMm: c.product.foldedW ? { w: c.product.foldedW, h: c.product.foldedH } : null,
        panels: c.product.panels, bleedMm: c.product.bleedMm, allowDownload: c.product.allowDownload,
      },
    }));

    // Same market + address + priced lines = the same checkout. Repeating it (double click, second tab, retry after
    // a timeout, refresh) returns the existing unpaid order instead of creating another.
    const fingerprint = createHash("sha256")
      .update(JSON.stringify({
        market, address, total: q.total,
        lines: itemRows.map((r) => [r.designId, r.paper, r.finish, r.tier, r.quantity, r.unitAmount]),
      }))
      .digest("hex");

    const pcfg = getPaymentConfig();
    const providerIsRazorpay = pcfg.provider === "razorpay";
    const livemode = pcfg.provider === "razorpay" && pcfg.livemode;
    const now = new Date();
    const result = await this.prisma.$transaction(async (tx) => {
      // Per-customer lock: concurrent checkouts of one customer run one after another.
      await lockUser(tx, ctx.user.id);
      const open = await tx.order.findFirst({ where: { userId: ctx.user.id, status: "PENDING_PAYMENT" } });
      if (open) {
        if (open.cartFingerprint === fingerprint && open.expiresAt && open.expiresAt > now) return { order: open, reused: true };
        // A different cart/address (or an expired order) replaces the old unpaid order. If its Razorpay order is paid
        // later anyway, the late payment is detected and refunded automatically.
        await tx.order.updateMany({
          where: { id: open.id, status: "PENDING_PAYMENT" },
          data: { status: "CANCELLED", cancelledAt: now, cancelReason: open.expiresAt && open.expiresAt <= now ? "expired" : "superseded" },
        });
      }
      const created = await tx.order.create({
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
          address,
          cartFingerprint: fingerprint,
          expiresAt: new Date(now.getTime() + config.ORDER_PENDING_TTL_MINUTES * 60 * 1000),
          items: { create: itemRows },
          ...(providerIsRazorpay
            ? { payments: { create: { provider: "razorpay", status: "created", amount: q.total, currency: q.currency, livemode } } }
            : {}),
        },
      });
      return { order: created, reused: false };
    });
    const order = result.order;
    if (!result.reused) await this.audit.log(ctx, "order.create", "Order", order.id, { total: order.total, currency: order.currency }, ip);

    // Razorpay: create (or reuse) the Razorpay Order. If Razorpay is down this throws 503 and nothing is charged;
    // the unpaid order is kept and the next attempt reuses it. There is no fallback to the fake payment.
    const payment = providerIsRazorpay ? await this.payments.ensureSession(order.id, ctx.user.id) : ({ provider: "fake" } as const);
    return {
      id: order.id,
      number: orderNumber(order.number),
      total: order.total,
      currency: order.currency,
      expiresAt: order.expiresAt,
      reused: result.reused,
      payment,
    };
  }

  /**
   * Built-in simulated payment for isolated automated tests and explicitly enabled local testing ONLY.
   * It exists only when PAYMENT_PROVIDER=fake with ALLOW_FAKE_PAYMENTS=true, which the API refuses to start with in
   * production. With Razorpay selected this endpoint always answers 403 and can never mark an order paid.
   */
  @Post("orders/:id/pay-test")
  @HttpCode(200)
  @Auth({ audience: "shop", roles: ["CUSTOMER"] })
  async payTest(@Ctx() ctx: AuthContext, @Param("id") id: string, @ClientIp() ip: string) {
    if (getPaymentConfig().provider !== "fake") throw new ForbiddenException("Test payments are turned off.");
    this.limiter.hit(`pay-test-user:${ctx.user.id}`, 15, 10 * 60 * 1000);
    this.limiter.hit(`pay-test-ip:${ip}`, 30, 10 * 60 * 1000);
    await this.payments.markPaidFake(ctx.user.id, id);
    return { ok: true };
  }

  @Get("me/orders")
  @Auth({ audience: "shop", roles: ["CUSTOMER"] })
  async mine(@Ctx() ctx: AuthContext) {
    const rows = await this.prisma.order.findMany({
      where: { userId: ctx.user.id },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        number: true,
        status: true,
        total: true,
        currency: true,
        createdAt: true,
        items: {
          select: {
            quantity: true,
          },
        },
      },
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

  @Get("me/orders/:id")
  @Auth({ audience: "shop", roles: ["CUSTOMER"] })
  async one(@Ctx() ctx: AuthContext, @Param("id") id: string) {
    const o = await this.prisma.order.findFirst({
      where: { id, userId: ctx.user.id },
      include: { items: { include: { job: true } }, payments: true },
    });
    if (!o) throw new NotFoundException();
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
      expiresAt: o.expiresAt,
      // Customer-safe payment state only (no provider ids). "paid" is true only after backend verification.
      payment: (() => {
        const latest = [...o.payments].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
        const paid = o.payments.some((p) => isSuccessfulPayment(p.status));
        return { status: paid ? "paid" : (latest?.status ?? "none"), canRetry: o.status === "PENDING_PAYMENT" && (!o.expiresAt || o.expiresAt > new Date()) };
      })(),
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
}
