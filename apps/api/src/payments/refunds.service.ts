import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { Prisma, type Refund } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { AuditService } from "../common/audit.service.js";
import type { AuthContext } from "../common/auth.types.js";
import { GatewayError, PaymentGateway, type GatewayRefund } from "./payment-gateway.js";
import { isSuccessfulPayment, lockOrder } from "./order-lock.js";

export type RefundSource = "admin" | "auto_late_capture" | "auto_duplicate" | "provider_dashboard";

export type RefundRequest = {
  orderId: string;
  /** Minor units. Must not exceed what is still refundable on the payment. */
  amount: number;
  reason: string;
  /** Same key + same order + same amount = the same refund, never a second one. */
  idempotencyKey: string;
  requesterId: string | null;
  source: RefundSource;
  /** Refund this payment instead of the order's paid payment (late/duplicate captures). */
  paymentId?: string;
  /** Who is asking, for the audit trail (null for system-initiated refunds). */
  actor?: Pick<AuthContext, "user"> | null;
  ip?: string;
};

export type RefundOutcome = { refund: Refund; replay: boolean };

const RESERVING: ("REQUESTED" | "PROCESSED")[] = ["REQUESTED", "PROCESSED"];
/** An unconfirmed provider call older than this is looked up at Razorpay before it is ever repeated. */
const CLAIM_STALE_MS = 10 * 60 * 1000;

function mapStatus(s: string): "REQUESTED" | "PROCESSED" | "FAILED" {
  return s === "processed" ? "PROCESSED" : s === "failed" ? "FAILED" : "REQUESTED";
}

@Injectable()
export class RefundsService {
  private readonly logger = new Logger(RefundsService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PaymentGateway) private readonly gateway: PaymentGateway,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  /**
   * Records a refund and asks the provider to move the money.
   *
   * Concurrency: the order row is locked first, then the refundable balance is computed from the refunds that
   * already reserve money (REQUESTED or PROCESSED). Two simultaneous requests are therefore serialised and the
   * second sees the first's reservation. A FAILED refund releases its reservation.
   *
   * A REQUESTED refund means "recorded, provider not confirmed yet". It is never reported as money returned.
   */
  async requestRefund(req: RefundRequest): Promise<RefundOutcome> {
    if (!Number.isInteger(req.amount) || req.amount <= 0) throw new BadRequestException("Enter a refund amount greater than zero.");

    const created = await this.prisma.$transaction(async (tx) => {
      await lockOrder(tx, req.orderId).catch(() => {
        throw new NotFoundException();
      });

      // Idempotent replay (checked after the lock so two identical concurrent requests cannot both create).
      const existing = await tx.refund.findUnique({ where: { idempotencyKey: req.idempotencyKey } });
      if (existing) {
        if (existing.orderId !== req.orderId || existing.amount !== req.amount) {
          throw new ConflictException("That idempotency key was already used for a different refund.");
        }
        return { refund: existing, replay: true, dispatch: false };
      }

      const order = await tx.order.findUniqueOrThrow({ where: { id: req.orderId } });
      const payments = await tx.payment.findMany({ where: { orderId: req.orderId }, orderBy: { createdAt: "asc" } });
      const payment = req.paymentId
        ? payments.find((p) => p.id === req.paymentId)
        : payments.find((p) => isSuccessfulPayment(p.status));
      if (!payment || !(isSuccessfulPayment(payment.status) || (payment.status === "review" && payment.providerPaymentId))) {
        throw new BadRequestException("This order has no completed payment, so there is nothing to refund.");
      }

      // Legacy refunds (before provider integration) have no paymentId; they still count against the order's payment.
      const reserved = await tx.refund.aggregate({
        _sum: { amount: true },
        where: { orderId: req.orderId, status: { in: RESERVING }, OR: [{ paymentId: payment.id }, { paymentId: null }] },
      });
      const remaining = payment.amount - (reserved._sum.amount ?? 0);
      if (req.amount > remaining) {
        throw new BadRequestException({
          statusCode: 400,
          message: `You can refund at most ${remaining} (minor units) on this payment.`,
          fields: { amount: "More than the remaining refundable amount." },
        });
      }

      const refund = await tx.refund.create({
        data: {
          orderId: req.orderId,
          paymentId: payment.id,
          amount: req.amount,
          currency: payment.currency,
          reason: req.reason,
          status: "REQUESTED",
          requesterId: req.requesterId,
          provider: payment.provider,
          idempotencyKey: req.idempotencyKey,
          source: req.source,
        },
      });

      // A full refund by staff takes precedence over fulfilment: unshipped jobs are cancelled in the SAME transaction
      // that holds the order lock, so a printer cannot start or ship the order while its money is going back.
      const fullyRefunded = req.amount === remaining && remaining === payment.amount;
      if (fullyRefunded && req.source === "admin" && ["PAID", "IN_PRODUCTION"].includes(order.status)) {
        await tx.productionJob.updateMany({
          where: { orderItem: { orderId: req.orderId }, status: { notIn: ["SHIPPED", "CANCELLED"] } },
          data: { status: "CANCELLED", holdReason: null },
        });
        const shipped = await tx.productionJob.count({ where: { orderItem: { orderId: req.orderId }, status: "SHIPPED" } });
        if (shipped === 0) {
          await tx.order.updateMany({
            where: { id: req.orderId, status: { in: ["PAID", "IN_PRODUCTION"] } },
            data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: "refunded" },
          });
        }
      }
      return { refund, replay: false, dispatch: true };
    });

    if (!created.dispatch) return { refund: created.refund, replay: true };

    await this.audit.log(req.actor ?? null, "order.refund_requested", "Order", req.orderId, { refundId: created.refund.id, amount: req.amount, source: req.source }, req.ip);
    const refund = await this.dispatch(created.refund.id);
    return { refund, replay: false };
  }

  /** Sends a REQUESTED refund to the provider. Safe to call repeatedly: a compare-and-set claim stops double sends. */
  async dispatch(refundId: string): Promise<Refund> {
    const refund = await this.prisma.refund.findUniqueOrThrow({ where: { id: refundId }, include: { payment: true } });
    if (refund.status !== "REQUESTED") return refund;

    // Built-in fake payments never touched real money, so their refunds are bookkeeping only (provider = "test").
    if (refund.provider === "test" || refund.payment?.provider === "test") {
      return this.prisma.refund.update({ where: { id: refund.id }, data: { status: "PROCESSED", processedAt: new Date() } });
    }
    const providerPaymentId = refund.payment?.providerPaymentId;
    if (!providerPaymentId) {
      return this.prisma.refund.update({ where: { id: refund.id }, data: { status: "FAILED", failureReason: "payment has no provider payment id" } });
    }

    const claim = await this.prisma.refund.updateMany({
      where: { id: refund.id, status: "REQUESTED", providerRefundId: null, providerRef: null },
      data: { providerRef: "claim" },
    });
    if (claim.count === 0) return this.prisma.refund.findUniqueOrThrow({ where: { id: refund.id } }); // someone else is sending it

    try {
      const r = await this.gateway.createRefund(providerPaymentId, {
        amount: refund.amount,
        receipt: refund.id,
        notes: { refundId: refund.id, orderId: refund.orderId },
      });
      return await this.adopt(refund.id, r);
    } catch (err) {
      if (err instanceof GatewayError && err.kind === "rejected") {
        this.logger.warn(`Refund ${refund.id} rejected by provider (${err.code ?? err.httpStatus ?? "?"})`);
        return this.prisma.refund.update({ where: { id: refund.id }, data: { status: "FAILED", failureReason: err.message.slice(0, 240) } });
      }
      // Unknown outcome: keep the claim, stay REQUESTED. The sweeper looks the refund up at Razorpay before any retry.
      this.logger.warn(`Refund ${refund.id}: provider outcome unknown, will reconcile`);
      return this.prisma.refund.findUniqueOrThrow({ where: { id: refund.id } });
    }
  }

  /** Copies provider state onto our refund row. Never moves a PROCESSED refund backwards. */
  private async adopt(refundId: string, r: GatewayRefund): Promise<Refund> {
    const next = mapStatus(r.status);
    const current = await this.prisma.refund.findUniqueOrThrow({ where: { id: refundId } });
    const status = current.status === "PROCESSED" ? "PROCESSED" : next;
    return this.prisma.refund.update({
      where: { id: refundId },
      data: {
        providerRefundId: r.id,
        providerRef: r.id,
        status,
        processedAt: status === "PROCESSED" ? (current.processedAt ?? new Date()) : null,
        failureReason: status === "FAILED" ? "provider reported the refund as failed" : null,
      },
    });
  }

  /** Webhook: refund.created / refund.processed / refund.failed. Idempotent and tolerant of any delivery order. */
  async applyRefundEvent(entity: GatewayRefund): Promise<"updated" | "created" | "ignored"> {
    const byProviderId = await this.prisma.refund.findUnique({ where: { providerRefundId: entity.id } });
    const ourId = entity.notes?.refundId;
    const refund = byProviderId ?? (ourId ? await this.prisma.refund.findUnique({ where: { id: ourId } }) : null);

    if (refund) {
      if (refund.amount !== entity.amount) this.logger.error(`Refund ${refund.id}: provider amount differs from ours`);
      const next = mapStatus(entity.status);
      // processed always wins (money moved); failed only applies to a still-open refund; pending only fills the id.
      const status = next === "PROCESSED" ? "PROCESSED" : next === "FAILED" && refund.status === "REQUESTED" ? "FAILED" : refund.status;
      await this.prisma.refund.update({
        where: { id: refund.id },
        data: {
          providerRefundId: refund.providerRefundId ?? entity.id,
          providerRef: refund.providerRefundId ?? entity.id,
          status,
          processedAt: status === "PROCESSED" ? (refund.processedAt ?? new Date()) : refund.processedAt,
          failureReason: status === "FAILED" ? "provider reported the refund as failed" : null,
        },
      });
      return "updated";
    }

    // A refund made directly in the Razorpay dashboard: record it so our books match the money that really moved.
    const payment = await this.prisma.payment.findUnique({ where: { provider_providerPaymentId: { provider: "razorpay", providerPaymentId: entity.payment_id } } });
    if (!payment) return "ignored";
    try {
      await this.prisma.refund.create({
        data: {
          orderId: payment.orderId,
          paymentId: payment.id,
          amount: entity.amount,
          currency: payment.currency,
          reason: "Refund created in the Razorpay dashboard",
          status: mapStatus(entity.status),
          provider: "razorpay",
          providerRefundId: entity.id,
          providerRef: entity.id,
          source: "provider_dashboard",
          processedAt: entity.status === "processed" ? new Date() : null,
        },
      });
      return "created";
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return "updated"; // concurrent duplicate delivery
      throw e;
    }
  }

  /**
   * Sweeper: settle REQUESTED refunds whose provider answer was never recorded (lost response, lost webhook).
   * Looks the refund up at Razorpay by our receipt first; only if it does not exist there is it sent again.
   */
  async reconcilePending(limit = 25): Promise<number> {
    const stale = new Date(Date.now() - 2 * 60 * 1000);
    const rows = await this.prisma.refund.findMany({
      where: { status: "REQUESTED", provider: "razorpay", updatedAt: { lt: stale } },
      include: { payment: true },
      orderBy: { createdAt: "asc" },
      take: limit,
    });
    let touched = 0;
    for (const refund of rows) {
      const providerPaymentId = refund.payment?.providerPaymentId;
      if (!providerPaymentId) continue;
      try {
        if (refund.providerRefundId) {
          const remote = (await this.gateway.fetchPaymentRefunds(providerPaymentId)).find((r) => r.id === refund.providerRefundId);
          if (remote) { await this.adopt(refund.id, remote); touched++; }
          continue;
        }
        const remote = (await this.gateway.fetchPaymentRefunds(providerPaymentId)).find((r) => r.receipt === refund.id || r.notes?.refundId === refund.id);
        if (remote) { await this.adopt(refund.id, remote); touched++; continue; }
        // Not at Razorpay. Only retry once the unconfirmed claim is old enough that the first call cannot still be in flight.
        if (Date.now() - refund.updatedAt.getTime() > CLAIM_STALE_MS) {
          await this.prisma.refund.updateMany({ where: { id: refund.id, status: "REQUESTED", providerRefundId: null }, data: { providerRef: null } });
          await this.dispatch(refund.id);
          touched++;
        }
      } catch (err) {
        this.logger.warn(`Refund ${refund.id}: reconcile skipped (${err instanceof GatewayError ? err.kind : "error"})`);
      }
    }
    return touched;
  }
}
