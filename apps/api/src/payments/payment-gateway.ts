/**
 * The narrow interface the payment code needs from Razorpay. The real implementation wraps the official
 * `razorpay` SDK (razorpay-gateway.ts); automated tests inject a scripted fake, so no test ever calls Razorpay.
 * Amounts are always integers in the smallest currency unit (paise for INR, cents for CAD).
 */

export type GatewayOrder = { id: string; amount: number; currency: string; status: string; receipt?: string | null };

export type GatewayPayment = {
  id: string;
  order_id: string | null;
  amount: number;
  currency: string;
  /** created | authorized | captured | refunded | failed */
  status: string;
  method?: string | null;
  captured?: boolean;
  amount_refunded?: number | null;
  error_code?: string | null;
  error_description?: string | null;
};

export type GatewayRefund = {
  id: string;
  payment_id: string;
  amount: number;
  currency?: string;
  /** pending | processed | failed */
  status: string;
  receipt?: string | null;
  notes?: Record<string, string> | null;
};

/**
 * rejected    = Razorpay answered and said no (invalid request, already captured, ...). Retrying the same call is pointless.
 * unavailable = no answer (timeout, network, 5xx, 429). The outcome is unknown: retry later and reconcile.
 */
export class GatewayError extends Error {
  constructor(
    message: string,
    public readonly kind: "rejected" | "unavailable",
    public readonly code?: string,
    public readonly httpStatus?: number,
  ) {
    super(message);
    this.name = "GatewayError";
  }
}

export abstract class PaymentGateway {
  abstract createOrder(p: { amount: number; currency: string; receipt: string; notes: Record<string, string> }): Promise<GatewayOrder>;
  abstract fetchPayment(paymentId: string): Promise<GatewayPayment>;
  abstract capturePayment(paymentId: string, amount: number, currency: string): Promise<GatewayPayment>;
  abstract fetchOrderPayments(orderId: string): Promise<GatewayPayment[]>;
  abstract createRefund(paymentId: string, p: { amount: number; receipt: string; notes: Record<string, string> }): Promise<GatewayRefund>;
  abstract fetchPaymentRefunds(paymentId: string): Promise<GatewayRefund[]>;
}

/** Used when PAYMENT_PROVIDER=fake: any attempt to reach Razorpay fails loudly instead of silently succeeding. */
export class DisabledGateway extends PaymentGateway {
  private fail(): never {
    throw new GatewayError("The Razorpay gateway is not enabled in this environment.", "rejected", "GATEWAY_DISABLED");
  }
  createOrder(): Promise<GatewayOrder> { return this.fail(); }
  fetchPayment(): Promise<GatewayPayment> { return this.fail(); }
  capturePayment(): Promise<GatewayPayment> { return this.fail(); }
  fetchOrderPayments(): Promise<GatewayPayment[]> { return this.fail(); }
  createRefund(): Promise<GatewayRefund> { return this.fail(); }
  fetchPaymentRefunds(): Promise<GatewayRefund[]> { return this.fail(); }
}
