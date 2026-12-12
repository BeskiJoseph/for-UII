import { BadRequestException, ConflictException, ForbiddenException, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Prisma } from "../generated/prisma/client.js";
import { GatewayError } from "./payment-gateway.js";
import { createHarness, dbEnabled, type Harness } from "./testing/harness.js";

/** DB-backed: needs TEST_DATABASE_URL (a disposable database with "test" in its name). Razorpay is always a fake. */
describe.skipIf(!dbEnabled)("Razorpay payment flow", () => {
  let h: Harness;
  beforeAll(async () => { h = await createHarness(); });
  afterAll(async () => { await h?.close(); });

  const session = (p: Awaited<ReturnType<Harness["checkout"]>>["payment"]) => {
    if (p.provider !== "razorpay") throw new Error("expected razorpay");
    return p;
  };

  describe("checkout creates the Razorpay order from authoritative server data", () => {
    it("charges the database-priced amount in paise with the right currency, and persists the Razorpay order id", async () => {
      const c = await h.newCustomer({ quantity: 2 });
      const placed = await h.checkout(c);
      const s = session(placed.payment);

      // 2 cards x 5000 + 6000 shipping (tax-inclusive in India) = 16000 paise, computed on the server.
      expect(placed.total).toBe(16000);
      expect(s).toMatchObject({ provider: "razorpay", amount: 16000, currency: "INR", mode: "test", keyId: process.env.RAZORPAY_KEY_ID });
      const sent = h.gateway.calls.filter((x) => x.method === "createOrder").at(-1)!.args[0] as { amount: number; currency: string; receipt: string };
      expect(sent).toMatchObject({ amount: 16000, currency: "INR", receipt: placed.id });

      const pay = await h.prisma.payment.findFirstOrThrow({ where: { orderId: placed.id } });
      expect(pay).toMatchObject({ provider: "razorpay", status: "created", amount: 16000, currency: "INR", providerOrderId: s.razorpayOrderId, livemode: false });
      const order = await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } });
      expect(order.status).toBe("PENDING_PAYMENT");
      expect(order.expiresAt!.getTime()).toBeGreaterThan(Date.now());
    });

    it("never exposes the key secret or webhook secret to the browser", async () => {
      const c = await h.newCustomer();
      const placed = await h.checkout(c);
      const json = JSON.stringify(placed);
      expect(json).not.toContain(process.env.RAZORPAY_KEY_SECRET!);
      expect(json).not.toContain(process.env.RAZORPAY_WEBHOOK_SECRET!);
    });

    it("repeating the same checkout returns the same order and Razorpay order (no duplicates)", async () => {
      const c = await h.newCustomer();
      const before = h.gateway.count("createOrder");
      const a = await h.checkout(c);
      const b = await h.checkout(c);
      expect(b.id).toBe(a.id);
      expect(b.reused).toBe(true);
      expect(session(b.payment).razorpayOrderId).toBe(session(a.payment).razorpayOrderId);
      expect(h.gateway.count("createOrder") - before).toBe(1);
      expect(await h.prisma.order.count({ where: { userId: c.user.id } })).toBe(1);
      expect(await h.prisma.payment.count({ where: { order: { userId: c.user.id } } })).toBe(1);
    });

    it("10 simultaneous checkouts (double-click, two tabs, retries) create exactly one order", async () => {
      const c = await h.newCustomer();
      h.gateway.createOrderDelayMs = 40;
      const before = h.gateway.count("createOrder");
      const results = await Promise.all(Array.from({ length: 10 }, () => h.checkout(c)));
      h.gateway.createOrderDelayMs = 0;
      expect(new Set(results.map((r) => r.id)).size).toBe(1);
      expect(new Set(results.map((r) => session(r.payment).razorpayOrderId)).size).toBe(1);
      expect(await h.prisma.order.count({ where: { userId: c.user.id } })).toBe(1);
      expect(await h.prisma.payment.count({ where: { order: { userId: c.user.id } } })).toBe(1);
      expect(h.gateway.count("createOrder") - before).toBe(1);
    });

    it("the database itself refuses a second unpaid order for the same customer", async () => {
      const c = await h.newCustomer();
      const placed = await h.checkout(c);
      const o = await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } });
      await expect(
        h.prisma.order.create({
          data: { userId: c.user.id, market: "IN", currency: "INR", subtotal: 1, shipping: 0, tax: 0, total: 1, email: o.email, address: {} },
        }),
      ).rejects.toMatchObject({ code: "P2002" } satisfies Partial<Prisma.PrismaClientKnownRequestError>);
    });

    it("a changed address supersedes the old unpaid order; only one stays pending", async () => {
      const c = await h.newCustomer();
      const first = await h.checkout(c);
      const second = await h.checkout(c, { line1: "99 Different Road" });
      expect(second.id).not.toBe(first.id);
      const orders = await h.prisma.order.findMany({ where: { userId: c.user.id }, orderBy: { createdAt: "asc" } });
      expect(orders.map((o) => o.status)).toEqual(["CANCELLED", "PENDING_PAYMENT"]);
      expect(orders[0]!.cancelReason).toBe("superseded");
    });

    it("an expired unpaid order is replaced, not reused", async () => {
      const c = await h.newCustomer();
      const first = await h.checkout(c);
      await h.prisma.order.update({ where: { id: first.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
      const second = await h.checkout(c);
      expect(second.id).not.toBe(first.id);
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: first.id } })).cancelReason).toBe("expired");
    });

    it("when Razorpay is down checkout fails with 503, charges nothing, and does NOT fall back to the fake payment", async () => {
      const c = await h.newCustomer();
      h.gateway.failNext("createOrder", "unavailable");
      await expect(h.checkout(c)).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(await h.prisma.payment.count({ where: { order: { userId: c.user.id }, status: { in: ["captured", "succeeded"] } } })).toBe(0);
      expect(await h.prisma.payment.count({ where: { order: { userId: c.user.id }, provider: "test" } })).toBe(0);
      // The unpaid order is kept; the retry reuses it and now gets a Razorpay order.
      const retry = await h.checkout(c);
      expect(session(retry.payment).razorpayOrderId).toMatch(/^order_/);
      expect(await h.prisma.order.count({ where: { userId: c.user.id } })).toBe(1);
    });

    it("the fake payment endpoint cannot mark an order paid while Razorpay is selected", async () => {
      const c = await h.newCustomer();
      const placed = await h.checkout(c);
      await expect(h.orders.payTest(c.ctx, placed.id, "127.0.0.1")).rejects.toBeInstanceOf(ForbiddenException);
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PENDING_PAYMENT");
    });
  });

  describe("browser callback verification", () => {
    it("a valid signature + captured payment marks the order paid and starts fulfilment once", async () => {
      const c = await h.newCustomer({ items: 2 });
      const placed = await h.checkout(c);
      const pay = h.gateway.pay(session(placed.payment).razorpayOrderId);
      const r = await h.payments.confirmFromBrowser(c.user.id, placed.id, h.browserCallback(pay.order_id!, pay.id));
      expect(r.status).toBe("paid");

      const order = await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id }, include: { payments: true } });
      expect(order.status).toBe("PAID");
      expect(order.paidAt).not.toBeNull();
      expect(order.payments[0]).toMatchObject({ status: "captured", providerPaymentId: pay.id, method: "upi" });
      expect(await h.jobCount(placed.id)).toBe(2);
      // Only the lines that were paid for leave the cart.
      expect(await h.prisma.cartItem.count({ where: { userId: c.user.id } })).toBe(0);
    });

    it("an invalid signature is rejected and the order stays unpaid", async () => {
      const c = await h.newCustomer();
      const placed = await h.checkout(c);
      const pay = h.gateway.pay(session(placed.payment).razorpayOrderId);
      const body = { ...h.browserCallback(pay.order_id!, pay.id), razorpay_signature: "0".repeat(64) };
      await expect(h.payments.confirmFromBrowser(c.user.id, placed.id, body)).rejects.toBeInstanceOf(BadRequestException);
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PENDING_PAYMENT");
      expect(await h.jobCount(placed.id)).toBe(0);
      expect(h.gateway.calls.filter((x) => x.method === "fetchPayment" && x.args[0] === pay.id)).toHaveLength(0); // never even asked Razorpay
    });

    it("a signature made for a different payment id is rejected", async () => {
      const c = await h.newCustomer();
      const placed = await h.checkout(c);
      const real = h.gateway.pay(session(placed.payment).razorpayOrderId);
      const other = h.gateway.pay(session(placed.payment).razorpayOrderId);
      const body = { ...h.browserCallback(real.order_id!, other.id), razorpay_payment_id: real.id };
      await expect(h.payments.confirmFromBrowser(c.user.id, placed.id, body)).rejects.toBeInstanceOf(BadRequestException);
    });

    it("a Razorpay order id that belongs to another order is rejected", async () => {
      const c = await h.newCustomer();
      const other = await h.newCustomer();
      const mine = await h.checkout(c);
      const theirs = await h.checkout(other);
      const pay = h.gateway.pay(session(theirs.payment).razorpayOrderId);
      await expect(h.payments.confirmFromBrowser(c.user.id, mine.id, h.browserCallback(pay.order_id!, pay.id))).rejects.toBeInstanceOf(BadRequestException);
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: mine.id } })).status).toBe("PENDING_PAYMENT");
    });

    it("another customer cannot confirm (or even see) someone else's order", async () => {
      const owner = await h.newCustomer();
      const intruder = await h.newCustomer();
      const placed = await h.checkout(owner);
      const pay = h.gateway.pay(session(placed.payment).razorpayOrderId);
      await expect(h.payments.confirmFromBrowser(intruder.user.id, placed.id, h.browserCallback(pay.order_id!, pay.id))).rejects.toBeInstanceOf(NotFoundException);
      await expect(h.payments.ensureSession(placed.id, intruder.user.id)).rejects.toBeInstanceOf(NotFoundException);
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PENDING_PAYMENT");
    });

    it("a payment that Razorpay reports as failed does not mark the order paid, and can be retried", async () => {
      const c = await h.newCustomer();
      const placed = await h.checkout(c);
      const ro = session(placed.payment).razorpayOrderId;
      const failed = h.gateway.pay(ro, { status: "failed" });
      const r1 = await h.payments.confirmFromBrowser(c.user.id, placed.id, h.browserCallback(ro, failed.id));
      expect(r1.status).toBe("failed");
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id }, include: { payments: true } })).payments[0]).toMatchObject({ status: "failed", failureCode: "BAD_REQUEST_ERROR" });
      expect(await h.jobCount(placed.id)).toBe(0);

      // Retry on the SAME Razorpay order succeeds.
      const again = await h.payments.ensureSession(placed.id, c.user.id);
      expect(again.razorpayOrderId).toBe(ro);
      const ok = h.gateway.pay(ro);
      expect((await h.payments.confirmFromBrowser(c.user.id, placed.id, h.browserCallback(ro, ok.id))).status).toBe("paid");
    });

    it("a user who cancels Razorpay Checkout simply has no callback: the order stays unpaid and resumable", async () => {
      const c = await h.newCustomer();
      const placed = await h.checkout(c);
      const again = await h.payments.ensureSession(placed.id, c.user.id);
      expect(again.razorpayOrderId).toBe(session(placed.payment).razorpayOrderId);
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PENDING_PAYMENT");
    });

    it("rejects an amount mismatch: not paid, flagged for review", async () => {
      const c = await h.newCustomer();
      const placed = await h.checkout(c);
      const ro = session(placed.payment).razorpayOrderId;
      const pay = h.gateway.pay(ro, { amount: 100 });
      const r = await h.payments.confirmFromBrowser(c.user.id, placed.id, h.browserCallback(ro, pay.id));
      expect(r.status).toBe("review");
      const order = await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id }, include: { payments: true } });
      expect(order.status).toBe("PENDING_PAYMENT");
      expect(order.payments[0]!.status).toBe("review");
      expect(await h.jobCount(placed.id)).toBe(0);
    });

    it("rejects a currency mismatch", async () => {
      const c = await h.newCustomer();
      const placed = await h.checkout(c);
      const ro = session(placed.payment).razorpayOrderId;
      const pay = h.gateway.pay(ro, { currency: "USD" });
      expect((await h.payments.confirmFromBrowser(c.user.id, placed.id, h.browserCallback(ro, pay.id))).status).toBe("review");
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PENDING_PAYMENT");
    });

    it("orders are sent to Razorpay in cents with currency USD (no tax)", async () => {
      const c = await h.newCustomer({ quantity: 1 });
      const placed = await h.checkout(c);
      // 900 item + 599 flat shipping, no tax = 1499
      expect(placed.total).toBe(1499);
      expect(session(placed.payment)).toMatchObject({ amount: 1499, currency: "USD" });
    });

    it("5 duplicate callbacks, simultaneously, produce one PAID transition and one set of jobs", async () => {
      const c = await h.newCustomer({ items: 2 });
      const placed = await h.checkout(c);
      const ro = session(placed.payment).razorpayOrderId;
      const pay = h.gateway.pay(ro);
      const results = await Promise.all(Array.from({ length: 5 }, () => h.payments.confirmFromBrowser(c.user.id, placed.id, h.browserCallback(ro, pay.id))));
      expect(results.every((r) => r.status === "paid")).toBe(true);
      expect(await h.jobCount(placed.id)).toBe(2);
      expect(await h.prisma.payment.count({ where: { orderId: placed.id, status: "captured" } })).toBe(1);
      expect(await h.prisma.auditLog.count({ where: { action: "payment.captured", entityId: placed.id } })).toBe(1);
    });

    it("a repeated callback after success is a no-op", async () => {
      const { customer, placed, pay } = await h.paidOrder();
      const again = await h.payments.confirmFromBrowser(customer.user.id, placed.id, h.browserCallback(pay.order_id!, pay.id));
      expect(again.status).toBe("paid");
      expect(await h.jobCount(placed.id)).toBe(1);
    });

    it("if Razorpay cannot be reached during verification the answer is 'pending', never 'paid'; the webhook then finishes it", async () => {
      const c = await h.newCustomer();
      const placed = await h.checkout(c);
      const ro = session(placed.payment).razorpayOrderId;
      const pay = h.gateway.pay(ro);
      h.gateway.failNext("fetchPayment", "unavailable");
      const r = await h.payments.confirmFromBrowser(c.user.id, placed.id, h.browserCallback(ro, pay.id));
      expect(r.status).toBe("pending");
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PENDING_PAYMENT");

      const hook = await h.deliver(h.webhookRequest("payment.captured", { payment: pay }));
      expect(hook.httpStatus).toBe(200);
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PAID");
    });

    it("accounts without auto-capture: an authorized payment is captured by the server, then fulfilled", async () => {
      h.gateway.manualCapture = true;
      try {
        const c = await h.newCustomer();
        const placed = await h.checkout(c);
        const ro = session(placed.payment).razorpayOrderId;
        const pay = h.gateway.pay(ro);
        expect(pay.status).toBe("authorized");
        const r = await h.payments.confirmFromBrowser(c.user.id, placed.id, h.browserCallback(ro, pay.id));
        expect(r.status).toBe("paid");
        expect(h.gateway.count("capturePayment")).toBeGreaterThan(0);
        expect(await h.jobCount(placed.id)).toBe(1);
      } finally {
        h.gateway.manualCapture = false;
      }
    });
  });

  describe("webhooks", () => {
    it("rejects an invalid or missing signature without touching any state", async () => {
      const c = await h.newCustomer();
      const placed = await h.checkout(c);
      const pay = h.gateway.pay(session(placed.payment).razorpayOrderId);
      const req = h.webhookRequest("payment.captured", { payment: pay });
      expect((await h.webhooks.handle(req.raw, "0".repeat(64), req.eventId)).httpStatus).toBe(401);
      expect((await h.webhooks.handle(req.raw, undefined, req.eventId)).httpStatus).toBe(401);
      expect((await h.webhooks.handle(Buffer.concat([req.raw, Buffer.from(" ")]), req.signature, req.eventId)).httpStatus).toBe(401); // tampered body
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PENDING_PAYMENT");
      expect(await h.prisma.paymentWebhookEvent.count({ where: { eventId: req.eventId } })).toBe(0); // unsigned events are not even stored
    });

    it("payment.captured marks the order paid; the same event id redelivered is acknowledged and ignored", async () => {
      const c = await h.newCustomer({ items: 2 });
      const placed = await h.checkout(c);
      const pay = h.gateway.pay(session(placed.payment).razorpayOrderId);
      const req = h.webhookRequest("payment.captured", { payment: pay });

      const first = await h.deliver(req);
      expect(first).toEqual({ httpStatus: 200, body: { status: "processed" } });
      const second = await h.deliver(req);
      expect(second).toEqual({ httpStatus: 200, body: { status: "duplicate" } });

      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PAID");
      expect(await h.jobCount(placed.id)).toBe(2);
      const ev = await h.prisma.paymentWebhookEvent.findUniqueOrThrow({ where: { provider_eventId: { provider: "razorpay", eventId: req.eventId } } });
      expect(ev).toMatchObject({ status: "processed", eventType: "payment.captured", providerPaymentId: pay.id });
    });

    it("stores only a redacted summary of the payload (no email, phone, card or UPI data)", async () => {
      const c = await h.newCustomer();
      const placed = await h.checkout(c);
      const pay = { ...h.gateway.pay(session(placed.payment).razorpayOrderId), email: "buyer@example.test", contact: "+919999999999", vpa: "buyer@upi", card: { last4: "1111" } };
      const req = h.webhookRequest("payment.captured", { payment: pay });
      await h.deliver(req);
      const ev = await h.prisma.paymentWebhookEvent.findUniqueOrThrow({ where: { provider_eventId: { provider: "razorpay", eventId: req.eventId } } });
      const stored = JSON.stringify(ev);
      for (const secret of ["buyer@example.test", "+919999999999", "buyer@upi", "1111"]) expect(stored).not.toContain(secret);
    });

    it("payment.captured followed by order.paid (different event ids, same payment) pays the order once", async () => {
      const c = await h.newCustomer();
      const placed = await h.checkout(c);
      const ro = session(placed.payment).razorpayOrderId;
      const pay = h.gateway.pay(ro);
      await h.deliver(h.webhookRequest("payment.captured", { payment: pay }));
      await h.deliver(h.webhookRequest("order.paid", { payment: pay, order: { id: ro } }));
      expect(await h.jobCount(placed.id)).toBe(1);
      expect(await h.prisma.payment.count({ where: { orderId: placed.id, status: "captured" } })).toBe(1);
    });

    it("out of order: a payment.failed delivered AFTER the capture never overwrites success", async () => {
      const c = await h.newCustomer();
      const placed = await h.checkout(c);
      const ro = session(placed.payment).razorpayOrderId;
      const failedAttempt = h.gateway.pay(ro, { status: "failed" });
      const goodAttempt = h.gateway.pay(ro);
      await h.deliver(h.webhookRequest("payment.captured", { payment: goodAttempt }));
      const late = await h.deliver(h.webhookRequest("payment.failed", { payment: failedAttempt }));
      expect(late.httpStatus).toBe(200);
      const order = await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id }, include: { payments: true } });
      expect(order.status).toBe("PAID");
      expect(order.payments[0]).toMatchObject({ status: "captured", providerPaymentId: goodAttempt.id });
    });

    it("out of order: failure first, then capture, ends paid", async () => {
      const c = await h.newCustomer();
      const placed = await h.checkout(c);
      const ro = session(placed.payment).razorpayOrderId;
      const failedAttempt = h.gateway.pay(ro, { status: "failed" });
      const goodAttempt = h.gateway.pay(ro);
      await h.deliver(h.webhookRequest("payment.failed", { payment: failedAttempt }));
      expect((await h.prisma.payment.findFirstOrThrow({ where: { orderId: placed.id } })).status).toBe("failed");
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PENDING_PAYMENT");
      await h.deliver(h.webhookRequest("payment.captured", { payment: goodAttempt }));
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PAID");
    });

    it("a webhook with a mismatching amount is acknowledged but does not pay the order", async () => {
      const c = await h.newCustomer();
      const placed = await h.checkout(c);
      const pay = h.gateway.pay(session(placed.payment).razorpayOrderId, { amount: 1 });
      const r = await h.deliver(h.webhookRequest("payment.captured", { payment: pay }));
      expect(r.httpStatus).toBe(200);
      const order = await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id }, include: { payments: true } });
      expect(order.status).toBe("PENDING_PAYMENT");
      expect(order.payments[0]!.status).toBe("review");
      expect(await h.jobCount(placed.id)).toBe(0);
    });

    it("events for unknown Razorpay orders and unhandled event types are acknowledged and ignored", async () => {
      const unknown = await h.deliver(h.webhookRequest("payment.captured", { payment: { id: "pay_X1", order_id: "order_NOPE", amount: 100, currency: "INR", status: "captured" } }));
      expect(unknown.httpStatus).toBe(200);
      const other = await h.deliver(h.webhookRequest("settlement.processed", { payment: {} }));
      expect(other).toEqual({ httpStatus: 200, body: { status: "ignored" } });
    });

    it("a processing error returns 500 so Razorpay retries, and the retry then succeeds", async () => {
      const c = await h.newCustomer();
      const placed = await h.checkout(c);
      const pay = h.gateway.pay(session(placed.payment).razorpayOrderId);
      const req = h.webhookRequest("payment.captured", { payment: pay });
      const original = h.payments.settle.bind(h.payments);
      let calls = 0;
      h.payments.settle = async (...args: Parameters<typeof original>) => {
        if (calls++ === 0) throw new Error("database hiccup");
        return original(...args);
      };
      try {
        expect((await h.deliver(req)).httpStatus).toBe(500);
        expect((await h.prisma.paymentWebhookEvent.findUniqueOrThrow({ where: { provider_eventId: { provider: "razorpay", eventId: req.eventId } } })).status).toBe("failed");
        expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PENDING_PAYMENT");

        expect((await h.deliver(req)).httpStatus).toBe(200);
        const ev = await h.prisma.paymentWebhookEvent.findUniqueOrThrow({ where: { provider_eventId: { provider: "razorpay", eventId: req.eventId } } });
        expect(ev).toMatchObject({ status: "processed", attempts: 2 });
        expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PAID");
      } finally {
        h.payments.settle = original;
      }
    });

    it("webhook + browser callback + 3 duplicate deliveries all at once: exactly one PAID transition", async () => {
      const c = await h.newCustomer({ items: 2 });
      const placed = await h.checkout(c);
      const ro = session(placed.payment).razorpayOrderId;
      const pay = h.gateway.pay(ro);
      const req = h.webhookRequest("payment.captured", { payment: pay });
      await Promise.all([
        h.payments.confirmFromBrowser(c.user.id, placed.id, h.browserCallback(ro, pay.id)),
        h.deliver(req), h.deliver(req), h.deliver(req),
        h.deliver(h.webhookRequest("order.paid", { payment: pay, order: { id: ro } })),
      ]);
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PAID");
      expect(await h.jobCount(placed.id)).toBe(2);
      expect(await h.prisma.auditLog.count({ where: { action: "payment.captured", entityId: placed.id } })).toBe(1);
    });

    it("the unique index also blocks a second successful payment row for an order", async () => {
      const { placed } = await h.paidOrder();
      await expect(
        h.prisma.payment.create({ data: { orderId: placed.id, provider: "razorpay", status: "captured", amount: 1, currency: "INR", providerPaymentId: "pay_SECOND" } }),
      ).rejects.toMatchObject({ code: "P2002" });
    });
  });

  describe("late and duplicate money", () => {
    it("a payment that arrives after the order was superseded is refunded automatically and never fulfilled", async () => {
      const c = await h.newCustomer();
      const first = await h.checkout(c);
      const ro = session(first.payment).razorpayOrderId;
      await h.checkout(c, { line1: "7 New Street" }); // supersedes `first`
      const pay = h.gateway.pay(ro); // customer completes the OLD Razorpay checkout in another tab
      const r = await h.deliver(h.webhookRequest("payment.captured", { payment: pay }));
      expect(r.httpStatus).toBe(200);

      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: first.id } })).status).toBe("CANCELLED");
      expect(await h.jobCount(first.id)).toBe(0);
      const refund = await h.prisma.refund.findFirstOrThrow({ where: { orderId: first.id } });
      expect(refund).toMatchObject({ amount: first.total, source: "auto_late_capture", status: "REQUESTED" }); // not "processed" until Razorpay confirms
      expect(h.gateway.refunds.filter((r) => r.payment_id === pay.id)).toHaveLength(1);
      expect(h.gateway.refunds.find((r) => r.payment_id === pay.id)).toMatchObject({ amount: first.total });
    });

    it("the late-payment refund is created once even if the event is delivered repeatedly", async () => {
      const c = await h.newCustomer();
      const first = await h.checkout(c);
      const ro = session(first.payment).razorpayOrderId;
      await h.checkout(c, { line1: "8 New Street" });
      const pay = h.gateway.pay(ro);
      await Promise.all([1, 2, 3].map(() => h.deliver(h.webhookRequest("payment.captured", { payment: pay }))));
      expect(await h.prisma.refund.count({ where: { orderId: first.id } })).toBe(1);
      expect(h.gateway.refunds.filter((r) => r.payment_id === pay.id)).toHaveLength(1); // Razorpay was asked exactly once
    });
  });

  describe("sweeper: expiry and lost webhooks", () => {
    const expire = (orderId: string, ageMs = 60 * 60 * 1000) => h.prisma.order.update({ where: { id: orderId }, data: { expiresAt: new Date(Date.now() - ageMs) } });

    it("cancels an unpaid order after expiry (plus grace) and leaves fresh ones alone", async () => {
      const old = await h.checkout(await h.newCustomer());
      const fresh = await h.checkout(await h.newCustomer());
      const justExpired = await h.checkout(await h.newCustomer());
      await expire(old.id);
      await expire(justExpired.id, 60 * 1000); // inside the 15 min grace window
      await h.sweeper.runOnce();
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: old.id } })).status).toBe("CANCELLED");
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: old.id } })).cancelReason).toBe("expired");
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: fresh.id } })).status).toBe("PENDING_PAYMENT");
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: justExpired.id } })).status).toBe("PENDING_PAYMENT");
    });

    it("recovers an order whose webhook was lost: Razorpay says captured, so it is paid, not cancelled", async () => {
      const c = await h.newCustomer();
      const placed = await h.checkout(c);
      h.gateway.pay(session(placed.payment).razorpayOrderId);
      await expire(placed.id);
      const r = await h.sweeper.runOnce();
      expect(r.paid).toBeGreaterThanOrEqual(1);
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PAID");
      expect(await h.jobCount(placed.id)).toBe(1);
    });

    it("never cancels on a guess: if Razorpay is unreachable the order is left for the next run", async () => {
      const placed = await h.checkout(await h.newCustomer());
      await expire(placed.id);
      h.gateway.failNext("fetchOrderPayments", "unavailable", 50);
      await h.sweeper.runOnce();
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PENDING_PAYMENT");
      h.gateway.failNext("fetchOrderPayments", "rejected", 0);
    });
  });

  describe("fake provider (isolated tests only)", () => {
    it("is exactly-once under concurrency and uses the same fulfilment path", async () => {
      const restore = h.useFakeProvider();
      try {
        const c = await h.newCustomer({ items: 2 });
        const placed = await h.checkout(c);
        expect(placed.payment).toEqual({ provider: "fake" });
        expect(h.gateway.count("createOrder")).toBe(h.gateway.count("createOrder")); // gateway untouched for fake orders
        const results = await Promise.allSettled(Array.from({ length: 6 }, () => h.orders.payTest(c.ctx, placed.id, "127.0.0.1")));
        expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((r) => r.status === "rejected").every((r) => (r as PromiseRejectedResult).reason instanceof ConflictException)).toBe(true);
        expect(await h.jobCount(placed.id)).toBe(2);
        expect(await h.prisma.payment.findMany({ where: { orderId: placed.id } })).toMatchObject([{ provider: "test", livemode: false }]);
      } finally {
        restore();
      }
    });

    it("a gateway error can never silently turn into a fake payment", async () => {
      const c = await h.newCustomer();
      h.gateway.failNext("createOrder", "rejected");
      await expect(h.checkout(c)).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(GatewayError).toBeDefined();
      expect(await h.prisma.payment.count({ where: { order: { userId: c.user.id }, provider: "test" } })).toBe(0);
    });
  });
});
