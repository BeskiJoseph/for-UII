import {
  GatewayError,
  PaymentGateway,
  type GatewayOrder,
  type GatewayPayment,
  type GatewayRefund,
} from "../payment-gateway.js";

type Method = "createOrder" | "fetchPayment" | "capturePayment" | "fetchOrderPayments" | "createRefund" | "fetchPaymentRefunds";

/**
 * In-memory stand-in for Razorpay. Tests script what the "customer" does (`pay`) and which calls fail, and can
 * assert exactly which calls the code made. Nothing here touches the network.
 */
export class FakeGateway extends PaymentGateway {
  calls: { method: Method; args: unknown[] }[] = [];
  orders = new Map<string, GatewayOrder>();
  payments = new Map<string, GatewayPayment>();
  refunds: GatewayRefund[] = [];
  /** Status new refunds get: Razorpay normally answers "pending" first and "processed" later via webhook. */
  refundStatus: "pending" | "processed" | "failed" = "pending";
  /** Next calls of a method fail with this kind (consumed one per call). */
  private failures = new Map<Method, ("rejected" | "unavailable")[]>();
  private seq = 0;
  /** Unique per instance so ids never collide with rows left in a reused scratch database. */
  private readonly run = Math.random().toString(36).slice(2, 8).replace(/[^a-z0-9]/gi, "x");
  private id(prefix: string) { return `${prefix}_FAKE${this.run}${++this.seq}`; }
  /** Delay (ms) before createOrder answers, to widen race windows in concurrency tests. */
  createOrderDelayMs = 0;
  /** When true, new payments become "authorized" and need an explicit capture (account without auto-capture). */
  manualCapture = false;

  failNext(method: Method, kind: "rejected" | "unavailable", times = 1) {
    this.failures.set(method, [...(this.failures.get(method) ?? []), ...Array(times).fill(kind)]);
  }

  count(method: Method) {
    return this.calls.filter((c) => c.method === method).length;
  }

  private enter(method: Method, args: unknown[]) {
    this.calls.push({ method, args });
    const kind = this.failures.get(method)?.shift();
    if (kind) throw new GatewayError(`fake ${method} ${kind}`, kind, kind === "rejected" ? "BAD_REQUEST_ERROR" : "TIMEOUT", kind === "rejected" ? 400 : 503);
  }

  /** The customer completes (or fails) a payment attempt on a Razorpay order. Returns the payment entity. */
  pay(orderId: string, o: { status?: GatewayPayment["status"]; amount?: number; currency?: string; method?: string } = {}): GatewayPayment {
    const order = this.orders.get(orderId);
    if (!order) throw new Error(`unknown fake order ${orderId}`);
    const status = o.status ?? (this.manualCapture ? "authorized" : "captured");
    const p: GatewayPayment = {
      id: this.id("pay"),
      order_id: orderId,
      amount: o.amount ?? order.amount,
      currency: o.currency ?? order.currency,
      status,
      method: o.method ?? "upi",
      captured: status === "captured",
      error_code: status === "failed" ? "BAD_REQUEST_ERROR" : null,
      error_description: status === "failed" ? "Payment failed at the bank" : null,
    };
    this.payments.set(p.id, p);
    return { ...p };
  }

  async createOrder(p: { amount: number; currency: string; receipt: string; notes: Record<string, string> }): Promise<GatewayOrder> {
    this.enter("createOrder", [p]);
    if (this.createOrderDelayMs) await new Promise((r) => setTimeout(r, this.createOrderDelayMs));
    const o: GatewayOrder = { id: this.id("order"), amount: p.amount, currency: p.currency, status: "created", receipt: p.receipt };
    this.orders.set(o.id, o);
    return { ...o };
  }

  async fetchPayment(paymentId: string): Promise<GatewayPayment> {
    this.enter("fetchPayment", [paymentId]);
    const p = this.payments.get(paymentId);
    if (!p) throw new GatewayError("fake: no such payment", "rejected", "BAD_REQUEST_ERROR", 400);
    return { ...p };
  }

  async capturePayment(paymentId: string, amount: number, currency: string): Promise<GatewayPayment> {
    this.enter("capturePayment", [paymentId, amount, currency]);
    const p = this.payments.get(paymentId);
    if (!p) throw new GatewayError("fake: no such payment", "rejected", "BAD_REQUEST_ERROR", 400);
    if (p.status === "captured") throw new GatewayError("fake: already captured", "rejected", "BAD_REQUEST_ERROR", 400);
    p.status = "captured";
    p.captured = true;
    return { ...p };
  }

  async fetchOrderPayments(orderId: string): Promise<GatewayPayment[]> {
    this.enter("fetchOrderPayments", [orderId]);
    return [...this.payments.values()].filter((p) => p.order_id === orderId).map((p) => ({ ...p }));
  }

  async createRefund(paymentId: string, p: { amount: number; receipt: string; notes: Record<string, string> }): Promise<GatewayRefund> {
    this.enter("createRefund", [paymentId, p]);
    const r: GatewayRefund = { id: this.id("rfnd"), payment_id: paymentId, amount: p.amount, status: this.refundStatus, receipt: p.receipt, notes: p.notes };
    this.refunds.push(r);
    return { ...r };
  }

  async fetchPaymentRefunds(paymentId: string): Promise<GatewayRefund[]> {
    this.enter("fetchPaymentRefunds", [paymentId]);
    return this.refunds.filter((r) => r.payment_id === paymentId).map((r) => ({ ...r }));
  }
}
