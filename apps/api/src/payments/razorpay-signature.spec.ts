import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { safeEqualHex, signCheckout, signWebhookBody, verifyCheckoutSignature, verifyWebhookSignature } from "./razorpay-signature.js";

const secret = "unitTestKeySecret_9f8e7d6c5b4a";
const whSecret = "unitTestWebhookSecret_1a2b3c4d5e6f7a8b";

describe("checkout signature (order_id|payment_id, HMAC-SHA256 with the key secret)", () => {
  const orderId = "order_Abc123";
  const paymentId = "pay_Xyz789";
  const good = createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");

  it("accepts the documented signature", () => {
    expect(signCheckout(orderId, paymentId, secret)).toBe(good); // helper agrees with the documented formula
    expect(verifyCheckoutSignature({ orderId, paymentId, signature: good, keySecret: secret })).toBe(true);
  });

  it("rejects a wrong signature, wrong ids, wrong secret and malformed input", () => {
    const flipped = (good[0] === "a" ? "b" : "a") + good.slice(1);
    expect(verifyCheckoutSignature({ orderId, paymentId, signature: flipped, keySecret: secret })).toBe(false);
    expect(verifyCheckoutSignature({ orderId: "order_Other", paymentId, signature: good, keySecret: secret })).toBe(false);
    expect(verifyCheckoutSignature({ orderId, paymentId: "pay_Other", signature: good, keySecret: secret })).toBe(false);
    expect(verifyCheckoutSignature({ orderId, paymentId, signature: good, keySecret: "another-secret-another-secret" })).toBe(false);
    expect(verifyCheckoutSignature({ orderId, paymentId, signature: "", keySecret: secret })).toBe(false);
    expect(verifyCheckoutSignature({ orderId, paymentId, signature: "not-hex!", keySecret: secret })).toBe(false);
    expect(verifyCheckoutSignature({ orderId, paymentId, signature: good.slice(0, -2), keySecret: secret })).toBe(false);
    expect(verifyCheckoutSignature({ orderId: "", paymentId, signature: good, keySecret: secret })).toBe(false);
  });

  it("does not accept the webhook secret as the key secret", () => {
    const withWebhookSecret = createHmac("sha256", whSecret).update(`${orderId}|${paymentId}`).digest("hex");
    expect(verifyCheckoutSignature({ orderId, paymentId, signature: withWebhookSecret, keySecret: secret })).toBe(false);
  });
});

describe("webhook signature (HMAC-SHA256 of the exact raw body with the webhook secret)", () => {
  const raw = Buffer.from('{\n  "event":   "payment.captured",\n  "payload": {}\n}\n');
  const sig = createHmac("sha256", whSecret).update(raw).digest("hex");

  it("accepts the signature of the exact raw bytes (Buffer or string)", () => {
    expect(signWebhookBody(raw, whSecret)).toBe(sig);
    expect(verifyWebhookSignature(raw, sig, whSecret)).toBe(true);
    expect(verifyWebhookSignature(raw.toString("utf8"), sig, whSecret)).toBe(true);
  });

  it("rejects the signature once the body is re-serialised, even though the JSON is equivalent", () => {
    const reserialised = Buffer.from(JSON.stringify(JSON.parse(raw.toString("utf8"))));
    expect(verifyWebhookSignature(reserialised, sig, whSecret)).toBe(false);
  });

  it("rejects missing, malformed and wrong-secret signatures", () => {
    expect(verifyWebhookSignature(raw, undefined, whSecret)).toBe(false);
    expect(verifyWebhookSignature(raw, "", whSecret)).toBe(false);
    expect(verifyWebhookSignature(raw, "zz", whSecret)).toBe(false);
    expect(verifyWebhookSignature(raw, sig, "")).toBe(false);
    expect(verifyWebhookSignature(raw, sig, secret)).toBe(false);
    expect(verifyWebhookSignature(Buffer.from("{}"), sig, whSecret)).toBe(false);
  });
});

describe("safeEqualHex", () => {
  it("is false for different lengths, odd lengths and non-hex without throwing", () => {
    expect(safeEqualHex("ab", "abcd")).toBe(false);
    expect(safeEqualHex("abc", "abc")).toBe(false);
    expect(safeEqualHex("gg", "gg")).toBe(false);
    expect(safeEqualHex("ab", "ab")).toBe(true);
  });
});
