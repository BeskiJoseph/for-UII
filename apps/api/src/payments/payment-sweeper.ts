import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { config } from "../config.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { AuditService } from "../common/audit.service.js";
import { lockOrder } from "./order-lock.js";
import { getPaymentConfig } from "./payment-config.js";
import { PaymentsService } from "./payments.service.js";
import { RefundsService } from "./refunds.service.js";

/** Wait this long past expiry before cancelling, so a customer who is mid-payment at the deadline is not cut off. */
export const EXPIRY_GRACE_MS = 15 * 60 * 1000;

/**
 * Background housekeeping for payments. Everything here is also safe to run on several instances at once
 * (each step is guarded and idempotent), so no distributed lock is required.
 *   1. Unpaid orders past their expiry: ask Razorpay first (a lost webhook may hide a successful payment),
 *      mark the order paid if so, cancel it otherwise. If Razorpay cannot be reached, leave it for the next run.
 *   2. Refunds whose provider answer never arrived: look them up at Razorpay before any retry.
 */
@Injectable()
export class PaymentSweeper implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PaymentSweeper.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PaymentsService) private readonly payments: PaymentsService,
    @Inject(RefundsService) private readonly refunds: RefundsService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  onModuleInit() {
    const seconds = config.PAYMENT_SWEEPER_INTERVAL_SECONDS;
    if (seconds <= 0) {
      this.logger.log("Payment sweeper disabled (PAYMENT_SWEEPER_INTERVAL_SECONDS=0)");
      return;
    }
    this.timer = setInterval(() => void this.runOnce().catch((e) => this.logger.error(`Sweeper run failed: ${e instanceof Error ? e.message : e}`)), seconds * 1000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async runOnce(now = new Date()): Promise<{ expired: number; paid: number; refunds: number }> {
    if (this.running) return { expired: 0, paid: 0, refunds: 0 };
    this.running = true;
    try {
      const isRazorpay = getPaymentConfig().provider === "razorpay";
      let expired = 0;
      let paid = 0;

      const due = await this.prisma.order.findMany({
        where: { status: "PENDING_PAYMENT", expiresAt: { lt: new Date(now.getTime() - EXPIRY_GRACE_MS) } },
        orderBy: { expiresAt: "asc" },
        take: 25,
        select: { id: true, payments: { where: { provider: "razorpay" }, select: { providerOrderId: true } } },
      });
      for (const o of due) {
        const hasSession = o.payments.some((p) => p.providerOrderId);
        if (hasSession) {
          if (!isRazorpay) continue;
          const state = await this.payments.reconcileOrder(o.id);
          if (state === "paid") { paid++; continue; }
          if (state === "unreachable" || state === "other") continue; // never cancel on a guess
        }
        if (await this.cancelExpired(o.id)) expired++;
      }
      const refunds = isRazorpay ? await this.refunds.reconcilePending() : 0;
      if (expired || paid || refunds) this.logger.log(`Sweeper: ${expired} expired, ${paid} recovered as paid, ${refunds} refunds reconciled`);
      return { expired, paid, refunds };
    } finally {
      this.running = false;
    }
  }

  private async cancelExpired(orderId: string): Promise<boolean> {
    const cancelled = await this.prisma.$transaction(async (tx) => {
      await lockOrder(tx, orderId);
      const r = await tx.order.updateMany({
        where: { id: orderId, status: "PENDING_PAYMENT" },
        data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: "expired" },
      });
      return r.count === 1;
    });
    if (cancelled) await this.audit.log(null, "order.expired", "Order", orderId);
    return cancelled;
  }
}
