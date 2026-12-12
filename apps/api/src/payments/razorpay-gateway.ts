import Razorpay from "razorpay";
import { Logger } from "@nestjs/common";
import {
  GatewayError,
  PaymentGateway,
  type GatewayOrder,
  type GatewayPayment,
  type GatewayRefund,
} from "./payment-gateway.js";
import type { PaymentConfig } from "./payment-config.js";

type RazorpayConfig = Extract<PaymentConfig, { provider: "razorpay" }>;

/** Razorpay's SDK rejects with { statusCode, error: { code, description } } for API errors, or an Error for network faults. */
function toGatewayError(op: string, err: unknown): GatewayError {
  if (err instanceof GatewayError) return err;
  const e = err as { statusCode?: number; error?: { code?: string; description?: string }; message?: string } | undefined;
  const status = typeof e?.statusCode === "number" ? e.statusCode : undefined;
  const code = e?.error?.code;
  // description is Razorpay's own public error text; it never contains our credentials.
  const description = (e?.error?.description ?? "").slice(0, 200);
  if (status !== undefined && status >= 400 && status < 500 && status !== 429) {
    return new GatewayError(`Razorpay rejected ${op}: ${description || code || status}`, "rejected", code, status);
  }
  return new GatewayError(`Razorpay ${op} is unavailable${status ? ` (HTTP ${status})` : ""}`, "unavailable", code, status);
}

/** Real gateway: the official Razorpay Node SDK, with a hard timeout (the SDK has none) and normalised errors. */
export class RazorpayGateway extends PaymentGateway {
  private readonly logger = new Logger("RazorpayGateway");
  private readonly sdk: Razorpay;
  private readonly timeoutMs: number;

  constructor(cfg: RazorpayConfig) {
    super();
    this.sdk = new Razorpay({ key_id: cfg.keyId, key_secret: cfg.keySecret });
    this.timeoutMs = cfg.apiTimeoutMs;
  }

  private async call<T>(op: string, fn: () => Promise<T>): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        fn(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new GatewayError(`Razorpay ${op} timed out`, "unavailable", "TIMEOUT")), this.timeoutMs);
        }),
      ]);
    } catch (err) {
      const ge = toGatewayError(op, err);
      this.logger.warn(`${op} failed: ${ge.kind}${ge.code ? ` (${ge.code})` : ""}${ge.httpStatus ? ` HTTP ${ge.httpStatus}` : ""}`);
      throw ge;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  createOrder(p: { amount: number; currency: string; receipt: string; notes: Record<string, string> }): Promise<GatewayOrder> {
    return this.call("orders.create", async () => (await this.sdk.orders.create(p)) as unknown as GatewayOrder);
  }

  fetchPayment(paymentId: string): Promise<GatewayPayment> {
    return this.call("payments.fetch", async () => (await this.sdk.payments.fetch(paymentId)) as unknown as GatewayPayment);
  }

  capturePayment(paymentId: string, amount: number, currency: string): Promise<GatewayPayment> {
    return this.call("payments.capture", async () => (await this.sdk.payments.capture(paymentId, amount, currency)) as unknown as GatewayPayment);
  }

  fetchOrderPayments(orderId: string): Promise<GatewayPayment[]> {
    return this.call("orders.fetchPayments", async () => {
      const r = (await this.sdk.orders.fetchPayments(orderId)) as unknown as { items?: GatewayPayment[] };
      return r.items ?? [];
    });
  }

  createRefund(paymentId: string, p: { amount: number; receipt: string; notes: Record<string, string> }): Promise<GatewayRefund> {
    return this.call(
      "payments.refund",
      async () => (await this.sdk.payments.refund(paymentId, { amount: p.amount, speed: "normal", receipt: p.receipt, notes: p.notes })) as unknown as GatewayRefund,
    );
  }

  fetchPaymentRefunds(paymentId: string): Promise<GatewayRefund[]> {
    return this.call("payments.fetchMultipleRefund", async () => {
      const r = (await this.sdk.payments.fetchMultipleRefund(paymentId)) as unknown as { items?: GatewayRefund[] };
      return r.items ?? [];
    });
  }
}
