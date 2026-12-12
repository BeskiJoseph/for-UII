import { Inject, Injectable, Logger } from "@nestjs/common";
import { createHash } from "node:crypto";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { getPaymentConfig } from "./payment-config.js";
import type { GatewayPayment, GatewayRefund } from "./payment-gateway.js";
import { PaymentsService } from "./payments.service.js";
import { RefundsService } from "./refunds.service.js";
import { verifyWebhookSignature } from "./razorpay-signature.js";

export type WebhookResult = { httpStatus: number; body: { status: string } };

type RazorpayEvent = {
  event?: string;
  payload?: {
    payment?: { entity?: GatewayPayment };
    order?: { entity?: { id?: string } };
    refund?: { entity?: GatewayRefund };
  };
};

/** Largest webhook body accepted (real payloads are a few KB). */
export const MAX_WEBHOOK_BYTES = 256 * 1024;

/**
 * Razorpay webhooks.
 *
 *  - Authenticity: HMAC-SHA256 of the exact raw bytes with the separate webhook secret. Unsigned or wrongly signed
 *    requests get 401 and are never parsed into actions.
 *  - Idempotency: the X-Razorpay-Event-Id header is stored in PaymentWebhookEvent under a unique key. A redelivery
 *    of a finished event is acknowledged without doing anything; an event that crashed half-way is processed again
 *    (every handler is itself idempotent and runs under the order lock).
 *  - Ordering: handlers never move state backwards (captured beats failed, processed beats pending), so delayed and
 *    out-of-order events converge on the right state.
 *  - Retries: 2xx = done. A processing error returns 500 so Razorpay redelivers.
 *  - Privacy: only ids, amounts, status and error codes are stored/logged. Never card, UPI, email or phone data.
 */
@Injectable()
export class WebhookService {
  private readonly logger = new Logger(WebhookService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PaymentsService) private readonly payments: PaymentsService,
    @Inject(RefundsService) private readonly refunds: RefundsService,
  ) {}

  async handle(rawBody: Buffer | undefined, signature: string | undefined, eventIdHeader: string | undefined): Promise<WebhookResult> {
    const cfg = getPaymentConfig();
    if (cfg.provider !== "razorpay") return { httpStatus: 404, body: { status: "not_enabled" } };
    if (!rawBody || rawBody.length === 0) return { httpStatus: 400, body: { status: "empty_body" } };
    if (rawBody.length > MAX_WEBHOOK_BYTES) return { httpStatus: 413, body: { status: "too_large" } };

    if (!verifyWebhookSignature(rawBody, signature, cfg.webhookSecret)) {
      this.logger.warn("Rejected webhook with an invalid or missing signature");
      return { httpStatus: 401, body: { status: "invalid_signature" } };
    }

    let evt: RazorpayEvent;
    try {
      evt = JSON.parse(rawBody.toString("utf8")) as RazorpayEvent;
    } catch {
      return { httpStatus: 400, body: { status: "invalid_json" } };
    }
    const type = typeof evt.event === "string" ? evt.event.slice(0, 80) : "";
    if (!type) return { httpStatus: 400, body: { status: "missing_event" } };

    const eventId = (eventIdHeader ?? "").trim().slice(0, 120) || `body:${createHash("sha256").update(rawBody).digest("hex")}`;
    const pay = evt.payload?.payment?.entity;
    const ref = evt.payload?.refund?.entity;
    const row = await this.claimEvent(eventId, type, {
      providerOrderId: pay?.order_id ?? evt.payload?.order?.entity?.id ?? null,
      providerPaymentId: pay?.id ?? ref?.payment_id ?? null,
      providerRefundId: ref?.id ?? null,
      summary: this.redact(type, pay, ref),
    });
    if (row.alreadyDone) {
      this.logger.log(`Duplicate webhook ${eventId} (${type}) acknowledged`);
      return { httpStatus: 200, body: { status: "duplicate" } };
    }

    try {
      const outcome = await this.dispatch(type, evt);
      await this.prisma.paymentWebhookEvent.update({
        where: { id: row.id },
        data: { status: outcome === "ignored" ? "ignored" : "processed", processedAt: new Date(), error: null },
      });
      return { httpStatus: 200, body: { status: outcome } };
    } catch (err) {
      const message = err instanceof Error ? err.message.slice(0, 300) : "error";
      this.logger.error(`Webhook ${eventId} (${type}) failed: ${message}`);
      await this.prisma.paymentWebhookEvent.update({ where: { id: row.id }, data: { status: "failed", error: message } }).catch(() => undefined);
      return { httpStatus: 500, body: { status: "error" } };
    }
  }

  /** Inserts the event, or finds the earlier delivery. Race-safe through the unique (provider, eventId) index. */
  private async claimEvent(
    eventId: string,
    eventType: string,
    ids: { providerOrderId: string | null; providerPaymentId: string | null; providerRefundId: string | null; summary: Prisma.InputJsonValue },
  ): Promise<{ id: string; alreadyDone: boolean }> {
    try {
      const created = await this.prisma.paymentWebhookEvent.create({ data: { provider: "razorpay", eventId, eventType, ...ids } });
      return { id: created.id, alreadyDone: false };
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) throw err;
      const existing = await this.prisma.paymentWebhookEvent.findUniqueOrThrow({ where: { provider_eventId: { provider: "razorpay", eventId } } });
      if (existing.status === "processed" || existing.status === "ignored") return { id: existing.id, alreadyDone: true };
      // received/failed before: process again, counting the attempt.
      await this.prisma.paymentWebhookEvent.update({ where: { id: existing.id }, data: { attempts: { increment: 1 } } });
      return { id: existing.id, alreadyDone: false };
    }
  }

  private async dispatch(type: string, evt: RazorpayEvent): Promise<"processed" | "ignored"> {
    const pay = evt.payload?.payment?.entity;
    switch (type) {
      case "payment.authorized":
      case "payment.captured":
      case "order.paid":
        if (!pay?.id || !pay.order_id) return "ignored";
        // payment.authorized: let the server fetch the truth and capture; captured/order.paid: apply the signed payload.
        await this.payments.settle(type === "payment.authorized" ? { ...pay, status: "authorized" } : { ...pay, status: pay.status || "captured" }, "webhook");
        return "processed";
      case "payment.failed":
        if (!pay?.id || !pay.order_id) return "ignored";
        await this.payments.applyFailed({ ...pay, status: "failed" });
        return "processed";
      case "refund.created":
      case "refund.processed":
      case "refund.failed": {
        const ref = evt.payload?.refund?.entity;
        if (!ref?.id) return "ignored";
        const status = type === "refund.processed" ? "processed" : type === "refund.failed" ? "failed" : (ref.status || "pending");
        const r = await this.refunds.applyRefundEvent({ ...ref, status });
        return r === "ignored" ? "ignored" : "processed";
      }
      default:
        return "ignored";
    }
  }

  /** Whitelist of non-sensitive fields kept for diagnostics. */
  private redact(type: string, pay?: GatewayPayment, ref?: GatewayRefund): Prisma.InputJsonValue {
    return {
      type,
      ...(pay ? { payment: { status: pay.status, amount: pay.amount, currency: pay.currency, method: pay.method ?? null, errorCode: pay.error_code ?? null } } : {}),
      ...(ref ? { refund: { status: ref.status, amount: ref.amount } } : {}),
    };
  }
}
