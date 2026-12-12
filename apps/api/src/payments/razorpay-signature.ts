import { createHmac, timingSafeEqual } from "node:crypto";

/** Constant-time comparison of two hex digests. Returns false for any malformed input instead of throwing. */
export function safeEqualHex(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length === 0 || a.length !== b.length || a.length % 2 !== 0) return false;
  if (!/^[0-9a-fA-F]+$/.test(a) || !/^[0-9a-fA-F]+$/.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

/**
 * Razorpay Checkout callback signature (documented procedure):
 *   generated_signature = HMAC_SHA256(razorpay_order_id + "|" + razorpay_payment_id, key_secret)  (hex)
 * The order id MUST be the one stored server-side for this order, never one taken from the browser alone.
 */
export function verifyCheckoutSignature(p: { orderId: string; paymentId: string; signature: string; keySecret: string }): boolean {
  if (!p.orderId || !p.paymentId || !p.signature || !p.keySecret) return false;
  const expected = createHmac("sha256", p.keySecret).update(`${p.orderId}|${p.paymentId}`).digest("hex");
  return safeEqualHex(expected, p.signature);
}

/**
 * Razorpay webhook signature (documented procedure):
 *   X-Razorpay-Signature = HMAC_SHA256(raw request body, webhook_secret)  (hex)
 * `rawBody` must be the exact bytes received. Parsing and re-serialising the JSON changes them and breaks the check.
 */
export function verifyWebhookSignature(rawBody: Buffer | string, signature: string | undefined, webhookSecret: string): boolean {
  if (!signature || !webhookSecret || rawBody === undefined || rawBody === null) return false;
  const expected = createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
  return safeEqualHex(expected, signature.trim());
}

/** Test/support helper: sign like Razorpay does. Never used by production code paths. */
export function signWebhookBody(rawBody: Buffer | string, webhookSecret: string): string {
  return createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
}

export function signCheckout(orderId: string, paymentId: string, keySecret: string): string {
  return createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest("hex");
}
