import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { brand } from "@magicalmails/configuration";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { AuditService } from "../common/audit.service.js";
import { RateLimiter } from "../common/rate-limiter.service.js";
import { loadProductionSettings } from "../catalogue/config.controller.js";
import { orderNumber } from "../commerce/order-number.js";
import { finalizeOrderPaid } from "./fulfilment.js";
import { isSuccessfulPayment, lockOrder } from "./order-lock.js";
import { getPaymentConfig, type PaymentConfig } from "./payment-config.js";
import { GatewayError, PaymentGateway, type GatewayPayment } from "./payment-gateway.js";
import { RefundsService } from "./refunds.service.js";
import { verifyCheckoutSignature } from "./razorpay-signature.js";

export type CheckoutSession = {
  provider: "razorpay";
  /** Public Key ID (rzp_test_... / rzp_live_...). The Key Secret never leaves the server. */
  keyId: string;
  razorpayOrderId: string;
  /** Authoritative amount in minor units (paise/cents) and currency, taken from our order, not from the browser. */
  amount: number;
  currency: string;
  mode: "test" | "live";
  name: string;
  description: string;
  prefill: { name?: string; email?: string; contact?: string };
};

export type CaptureKind = "paid" | "duplicate" | "late" | "mismatch" | "conflict" | "unknown_order" | "not_captured";
export type CaptureOutcome = { kind: CaptureKind; orderId?: string; paymentId?: string };

export type BrowserConfirmation = {
  status: "paid" | "pending" | "failed" | "refunding" | "review";
  orderStatus: string;
  message?: string;
};

type RazorpayConfig = Extract<PaymentConfig, { provider: "razorpay" }>;

const RETRYABLE_STATES = ["created", "attempted", "failed"];

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PaymentGateway) private readonly gateway: PaymentGateway,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(RefundsService) private readonly refunds: RefundsService,
    @Inject(RateLimiter) private readonly limiter: RateLimiter,
  ) {}

  /** The Razorpay configuration, or a clear error when this process runs another provider. Never falls back to fake. */
  private razorpay(): RazorpayConfig {
    const c = getPaymentConfig();
    if (c.provider !== "razorpay") throw new ServiceUnavailableException("Online payments are not enabled in this environment.");
    return c;
  }

  /* ------------------------------------------------------------------ session (Razorpay Order) */

  private readonly inflight = new Map<string, Promise<CheckoutSession>>();

  /**
   * Returns the data Razorpay Checkout needs for this order, creating the Razorpay Order first if needed.
   * Safe to call any number of times: one internal order maps to exactly one Razorpay Order. Concurrent calls in this
   * process share one creation call; across processes the compare-and-set below keeps a single winner.
   */
  ensureSession(orderId: string, userId: string): Promise<CheckoutSession> {
    const key = `${userId}:${orderId}`;
    const running = this.inflight.get(key);
    if (running) return running;
    const p = this.createSession(orderId, userId).finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    return p;
  }

  private async createSession(orderId: string, userId: string): Promise<CheckoutSession> {
    const cfg = this.razorpay();
    const order = await this.prisma.order.findFirst({ where: { id: orderId, userId } });
    if (!order) throw new NotFoundException();
    if (order.status !== "PENDING_PAYMENT") throw new ConflictException("This order is no longer waiting for payment.");
    if (order.expiresAt && order.expiresAt.getTime() <= Date.now()) {
      throw new ConflictException("This order has expired. Please go back to your cart and check out again.");
    }

    // Make sure the (single) session row exists. The order lock makes concurrent callers agree on one row.
    let payment = await this.prisma.$transaction(async (tx) => {
      await lockOrder(tx, order.id);
      const existing = await tx.payment.findFirst({ where: { orderId: order.id, provider: "razorpay" } });
      if (existing) return existing;
      return tx.payment.create({
        data: { orderId: order.id, provider: "razorpay", status: "created", amount: order.total, currency: order.currency, livemode: cfg.livemode },
      });
    });

    if (!payment.providerOrderId) {
      try {
        const rz = await this.gateway.createOrder({
          amount: order.total,
          currency: order.currency,
          receipt: order.id,
          notes: { orderId: order.id, orderNumber: orderNumber(order.number) },
        });
        if (rz.amount !== order.total || rz.currency !== order.currency) {
          this.logger.error(`Razorpay order ${rz.id} does not match order ${order.id}`);
          throw new ServiceUnavailableException("We could not start the payment. Please try again.");
        }
        // Compare-and-set: if two requests raced, the first writer wins and the other adopts its Razorpay order.
        await this.prisma.payment.updateMany({
          where: { id: payment.id, providerOrderId: null },
          data: { providerOrderId: rz.id, providerRef: rz.id, livemode: cfg.livemode },
        });
        payment = await this.prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
      } catch (err) {
        if (err instanceof ServiceUnavailableException) throw err;
        if (err instanceof GatewayError) {
          this.logger.warn(`Could not create Razorpay order for ${order.id}: ${err.kind}`);
          throw new ServiceUnavailableException(
            err.kind === "rejected"
              ? "Online payment is not available for this order right now. Please contact support."
              : "We could not reach the payment provider. Nothing was charged. Please try again in a moment.",
          );
        }
        throw err;
      }
    }

    const address = order.address as Record<string, string | null>;
    return {
      provider: "razorpay",
      keyId: cfg.keyId,
      razorpayOrderId: payment.providerOrderId!,
      amount: payment.amount,
      currency: payment.currency,
      mode: cfg.mode,
      name: brand.name,
      description: `Order ${orderNumber(order.number)}`,
      prefill: { name: address.name ?? undefined, email: order.email, contact: address.phone ?? undefined },
    };
  }

  /* ------------------------------------------------------------------ browser callback */

  /**
   * Called by the storefront after Razorpay Checkout succeeds. The browser is NOT trusted to say "paid":
   *   1. the order must belong to the signed-in customer and own that Razorpay order id;
   *   2. the checkout signature (HMAC-SHA256 of "order_id|payment_id" with the Key Secret) must be valid;
   *   3. the payment is then fetched from Razorpay with the server's credentials, and only a payment that
   *      Razorpay itself reports as captured (for the right order, amount and currency) marks the order paid.
   * If Razorpay cannot be reached right now, the answer is "pending": the verified webhook or the sweeper finishes it.
   */
  async confirmFromBrowser(
    userId: string,
    orderId: string,
    body: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string },
    ip?: string,
  ): Promise<BrowserConfirmation> {
    const cfg = this.razorpay();
    this.limiter.hit(`pay-verify-user:${userId}`, 30, 10 * 60 * 1000);

    const order = await this.prisma.order.findFirst({ where: { id: orderId, userId }, include: { payments: { where: { provider: "razorpay" } } } });
    if (!order) throw new NotFoundException();
    const session = order.payments[0];
    if (!session?.providerOrderId) throw new ConflictException("No payment was started for this order.");
    if (body.razorpay_order_id !== session.providerOrderId) {
      await this.audit.log(null, "payment.verify_order_mismatch", "Order", order.id, undefined, ip);
      throw new BadRequestException("That payment does not belong to this order.");
    }
    const signatureOk = verifyCheckoutSignature({
      orderId: session.providerOrderId,
      paymentId: body.razorpay_payment_id,
      signature: body.razorpay_signature,
      keySecret: cfg.keySecret,
    });
    if (!signatureOk) {
      await this.audit.log(null, "payment.signature_invalid", "Order", order.id, undefined, ip);
      throw new BadRequestException("We could not verify this payment.");
    }

    if (isSuccessfulPayment(session.status)) return { status: "paid", orderStatus: order.status };

    let entity: GatewayPayment;
    try {
      entity = await this.gateway.fetchPayment(body.razorpay_payment_id);
    } catch (err) {
      if (err instanceof GatewayError && err.kind === "rejected") throw new BadRequestException("We could not verify this payment.");
      this.logger.warn(`Order ${order.id}: Razorpay unreachable during verify, leaving it to webhook/sweeper`);
      return { status: "pending", orderStatus: order.status, message: "We are confirming your payment with the bank. This page will update shortly." };
    }
    if (entity.order_id !== session.providerOrderId) {
      await this.audit.log(null, "payment.verify_order_mismatch", "Order", order.id, undefined, ip);
      throw new BadRequestException("That payment does not belong to this order.");
    }

    const r = await this.settle(entity, "client_verify");
    const fresh = await this.prisma.order.findUniqueOrThrow({ where: { id: order.id }, select: { status: true } });
    switch (r.kind) {
      case "paid":
      case "duplicate":
        return { status: "paid", orderStatus: fresh.status };
      case "late":
        return { status: "refunding", orderStatus: fresh.status, message: "Your payment arrived after this order was closed, so it is being refunded automatically." };
      case "mismatch":
      case "conflict":
        return { status: "review", orderStatus: fresh.status, message: "We received your payment but need to check it manually. We will contact you; you have not been charged twice." };
      case "not_captured": {
        const failed = entity.status === "failed";
        return failed
          ? { status: "failed", orderStatus: fresh.status, message: entity.error_description ?? "The payment was not completed. You can try again." }
          : { status: "pending", orderStatus: fresh.status, message: "We are confirming your payment with the bank." };
      }
      default:
        return { status: "pending", orderStatus: fresh.status };
    }
  }

  /* ------------------------------------------------------------------ applying provider state */

  /** Dispatch on the payment status Razorpay reports. Used by browser verify, webhooks and the sweeper. */
  async settle(entity: GatewayPayment, source: string): Promise<CaptureOutcome> {
    if (!entity.order_id) return { kind: "unknown_order" };
    if (entity.status === "captured") return this.applyCaptured(entity, source);
    if (entity.status === "failed") {
      await this.applyFailed(entity);
      return { kind: "not_captured" };
    }
    if (entity.status === "authorized") {
      // Only capture a payment that matches what we asked Razorpay to collect.
      const session = await this.prisma.payment.findUnique({ where: { provider_providerOrderId: { provider: "razorpay", providerOrderId: entity.order_id } } });
      if (!session) return { kind: "unknown_order" };
      if (entity.amount !== session.amount || entity.currency !== session.currency) return this.applyCaptured({ ...entity, status: "captured" }, source); // records the mismatch for review, captures nothing
      let latest: GatewayPayment;
      try {
        latest = await this.gateway.capturePayment(entity.id, session.amount, session.currency);
      } catch (err) {
        if (!(err instanceof GatewayError)) throw err;
        // "already captured" (auto-capture is on) is a rejection; either way ask Razorpay for the truth.
        latest = await this.gateway.fetchPayment(entity.id);
      }
      if (latest.status === "captured") return this.applyCaptured(latest, source);
      await this.prisma.payment.updateMany({
        where: { id: session.id, status: { in: RETRYABLE_STATES } },
        data: { status: "authorized", providerPaymentId: entity.id, method: entity.method ?? null },
      });
      return { kind: "not_captured" };
    }
    return { kind: "not_captured" };
  }

  /**
   * A payment is captured at Razorpay. Validates it against our records and, if the order is still waiting,
   * marks it paid and starts fulfilment. All inside one transaction holding the order lock, so any number of
   * simultaneous or repeated confirmations (browser, webhook, sweeper) produce exactly one PAID transition.
   */
  async applyCaptured(entity: GatewayPayment, source: string): Promise<CaptureOutcome> {
    if (!entity.order_id) return { kind: "unknown_order" };
    const found = await this.prisma.payment.findUnique({ where: { provider_providerOrderId: { provider: "razorpay", providerOrderId: entity.order_id } } });
    if (!found) return { kind: "unknown_order" };
    const settings = await loadProductionSettings(this.prisma);

    let outcome: CaptureOutcome;
    try {
      outcome = await this.prisma.$transaction(async (tx): Promise<CaptureOutcome> => {
        await lockOrder(tx, found.orderId);
        const payment = await tx.payment.findUniqueOrThrow({ where: { id: found.id } });
        const base = { orderId: payment.orderId, paymentId: payment.id };

        if (entity.status !== "captured") return { kind: "not_captured", ...base };

        // Amount, currency and order association must match what we asked Razorpay to collect.
        if (entity.amount !== payment.amount || entity.currency !== payment.currency || entity.order_id !== payment.providerOrderId) {
          if (!isSuccessfulPayment(payment.status)) {
            await tx.payment.update({ where: { id: payment.id }, data: { status: "review", failureCode: "MISMATCH", failureReason: "amount, currency or order did not match" } });
          }
          return { kind: "mismatch", ...base };
        }

        if (isSuccessfulPayment(payment.status)) {
          return { kind: payment.providerPaymentId === entity.id || payment.providerPaymentId === null ? "duplicate" : "conflict", ...base };
        }

        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: "captured",
            providerPaymentId: entity.id,
            method: entity.method ?? payment.method,
            capturedAt: new Date(),
            failureCode: null,
            failureReason: null,
          },
        });

        const paid = await finalizeOrderPaid(tx, payment.orderId, settings);
        return { kind: paid ? "paid" : "late", ...base };
      });
    } catch (err) {
      // The one-success-per-order / one-provider-payment-id constraints fired: a second, conflicting capture.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        this.logger.error(`Conflicting capture for order ${found.orderId}; flagged for review`);
        await this.prisma.payment.updateMany({
          where: { id: found.id, status: { notIn: ["captured", "succeeded"] } },
          data: { status: "review", failureCode: "CONFLICT", failureReason: "conflicting capture" },
        });
        return { kind: "conflict", orderId: found.orderId, paymentId: found.id };
      }
      throw err;
    }

    if (outcome.kind === "paid") {
      this.logger.log(`Order ${outcome.orderId} paid (source ${source})`);
      await this.audit.log(null, "payment.captured", "Order", outcome.orderId, { paymentId: outcome.paymentId, source });
    } else if (outcome.kind === "late") {
      // Money arrived for an order that is cancelled/expired/already paid by another payment: send it back.
      this.logger.warn(`Order ${outcome.orderId}: payment captured after the order closed, refunding automatically`);
      await this.audit.log(null, "payment.late_capture", "Order", outcome.orderId, { paymentId: outcome.paymentId, source });
      await this.refundUnusableCapture(outcome.orderId!, outcome.paymentId!);
    } else if (outcome.kind === "mismatch" || outcome.kind === "conflict") {
      this.logger.error(`Order ${outcome.orderId}: payment ${outcome.kind}, needs manual review (source ${source})`);
      await this.audit.log(null, `payment.${outcome.kind}`, "Order", outcome.orderId!, { paymentId: outcome.paymentId, source });
    }
    return outcome;
  }

  private async refundUnusableCapture(orderId: string, paymentId: string) {
    const payment = await this.prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
    try {
      await this.refunds.requestRefund({
        orderId,
        paymentId,
        amount: payment.amount,
        reason: "Payment received after the order was closed",
        idempotencyKey: `auto:${paymentId}`,
        requesterId: null,
        source: "auto_late_capture",
      });
    } catch (err) {
      // The refund row is retried by the sweeper if it exists; log loudly if even that failed.
      this.logger.error(`Automatic refund for payment ${paymentId} could not be created: ${err instanceof Error ? err.message : "error"}`);
    }
  }

  /** A failed attempt. Never touches a captured payment (late or out-of-order failure events are ignored). */
  async applyFailed(entity: GatewayPayment): Promise<"recorded" | "ignored"> {
    if (!entity.order_id) return "ignored";
    const found = await this.prisma.payment.findUnique({ where: { provider_providerOrderId: { provider: "razorpay", providerOrderId: entity.order_id } } });
    if (!found) return "ignored";
    return this.prisma.$transaction(async (tx) => {
      await lockOrder(tx, found.orderId);
      const payment = await tx.payment.findUniqueOrThrow({ where: { id: found.id } });
      if (!RETRYABLE_STATES.includes(payment.status)) return "ignored" as const; // captured/authorized/review win over a failure
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: "failed",
          failureCode: entity.error_code?.slice(0, 80) ?? null,
          failureReason: entity.error_description?.slice(0, 200) ?? null,
          method: entity.method ?? payment.method,
        },
      });
      return "recorded" as const;
    });
  }

  /* ------------------------------------------------------------------ reconciliation (lost webhooks) */

  /** Asks Razorpay what happened to this order's payment and applies it. Returns true if the order became paid. */
  async reconcileOrder(orderId: string): Promise<"paid" | "unpaid" | "unreachable" | "other"> {
    const session = await this.prisma.payment.findFirst({ where: { orderId, provider: "razorpay", providerOrderId: { not: null } } });
    if (!session?.providerOrderId) return "unpaid";
    let items: GatewayPayment[];
    try {
      items = await this.gateway.fetchOrderPayments(session.providerOrderId);
    } catch {
      return "unreachable";
    }
    for (const p of items) {
      const r = await this.settle({ ...p, order_id: p.order_id ?? session.providerOrderId }, "sweeper");
      if (r.kind === "paid" || r.kind === "duplicate") return "paid";
      if (r.kind !== "not_captured" && r.kind !== "unknown_order") return "other";
    }
    return "unpaid";
  }

  /* ------------------------------------------------------------------ fake provider (tests only) */

  /**
   * The built-in simulated payment. Only reachable when PAYMENT_PROVIDER=fake (never in production). It uses the
   * same locked, exactly-once finalisation as real payments so tests exercise the real fulfilment path.
   */
  async markPaidFake(userId: string, orderId: string): Promise<void> {
    if (getPaymentConfig().provider !== "fake") throw new ConflictException("Test payments are not enabled.");
    const order = await this.prisma.order.findFirst({ where: { id: orderId, userId } });
    if (!order) throw new NotFoundException();
    const settings = await loadProductionSettings(this.prisma);
    await this.prisma.$transaction(async (tx) => {
      await lockOrder(tx, order.id);
      const current = await tx.order.findUniqueOrThrow({ where: { id: order.id } });
      if (current.status !== "PENDING_PAYMENT") throw new ConflictException("This order is already paid or closed.");
      await tx.payment.create({
        data: {
          orderId: order.id, provider: "test", providerRef: `test_${order.id.slice(0, 8)}`, status: "captured",
          amount: current.total, currency: current.currency, livemode: false, capturedAt: new Date(),
        },
      });
      if (!(await finalizeOrderPaid(tx, order.id, settings))) throw new ConflictException("This order is already paid or closed.");
    });
    await this.audit.log(null, "order.paid_test", "Order", order.id);
  }
}
