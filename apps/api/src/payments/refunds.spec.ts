import { BadRequestException, ConflictException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { lockOrder } from "./order-lock.js";
import { createHarness, dbEnabled, type Harness } from "./testing/harness.js";

describe.skipIf(!dbEnabled)("Refunds", () => {
  let h: Harness;
  let staffId: string;
  beforeAll(async () => {
    h = await createHarness();
    staffId = (await h.prisma.user.create({ data: { email: `admin-${randomUUID()}@payments.test`, name: "Admin", passwordHash: "x", role: "ADMIN" } })).id;
  });
  afterAll(async () => { await h?.close(); });

  const req = (orderId: string, amount: number, key = randomUUID(), extra: object = {}) => ({
    orderId, amount, reason: "Customer asked", idempotencyKey: `admin:${key}`, requesterId: staffId, source: "admin" as const, ...extra,
  });
  const refundFor = (payId: string) => h.gateway.refunds.filter((r) => r.payment_id === payId);

  it("records a partial refund as REQUESTED (not money returned) and asks Razorpay exactly once", async () => {
    const { placed, pay } = await h.paidOrder();
    const { refund, replay } = await h.refunds.requestRefund(req(placed.id, 4000));
    expect(replay).toBe(false);
    expect(refund).toMatchObject({ status: "REQUESTED", amount: 4000, provider: "razorpay", source: "admin" });
    expect(refund.providerRefundId).toMatch(/^rfnd_/);
    expect(refundFor(pay.id)).toHaveLength(1);
    expect(refundFor(pay.id)[0]).toMatchObject({ amount: 4000, receipt: refund.id });
    // A partial refund does not touch fulfilment.
    expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PAID");
    expect(await h.prisma.productionJob.count({ where: { orderItem: { orderId: placed.id }, status: "QUEUED" } })).toBe(1);
  });

  it("becomes PROCESSED only when Razorpay's refund.processed webhook arrives; replays and old 'pending' events do not regress it", async () => {
    const { placed, pay } = await h.paidOrder();
    const { refund } = await h.refunds.requestRefund(req(placed.id, 3000));
    const entity = { id: refund.providerRefundId!, payment_id: pay.id, amount: 3000, notes: { refundId: refund.id } };
    await h.deliver(h.webhookRequest("refund.processed", { refund: { ...entity, status: "processed" } }));
    expect((await h.prisma.refund.findUniqueOrThrow({ where: { id: refund.id } })).status).toBe("PROCESSED");
    await h.deliver(h.webhookRequest("refund.created", { refund: { ...entity, status: "pending" } })); // late, out of order
    await h.deliver(h.webhookRequest("refund.failed", { refund: { ...entity, status: "failed" } })); // cannot undo a processed refund
    const after = await h.prisma.refund.findUniqueOrThrow({ where: { id: refund.id } });
    expect(after.status).toBe("PROCESSED");
    expect(after.processedAt).not.toBeNull();
  });

  it("refund.failed releases the reserved amount so the money can be refunded again", async () => {
    const { placed, pay } = await h.paidOrder();
    const { refund } = await h.refunds.requestRefund(req(placed.id, 16000)); // everything reserved
    await expect(h.refunds.requestRefund(req(placed.id, 100))).rejects.toBeInstanceOf(BadRequestException);
    await h.deliver(h.webhookRequest("refund.failed", { refund: { id: refund.providerRefundId!, payment_id: pay.id, amount: 16000, status: "failed", notes: { refundId: refund.id } } }));
    expect((await h.prisma.refund.findUniqueOrThrow({ where: { id: refund.id } })).status).toBe("FAILED");
    await expect(h.refunds.requestRefund(req(placed.id, 100))).resolves.toBeDefined();
  });

  it("is idempotent: the same key returns the same refund and Razorpay is asked once", async () => {
    const { placed, pay } = await h.paidOrder();
    const key = randomUUID();
    const a = await h.refunds.requestRefund(req(placed.id, 2000, key));
    const b = await h.refunds.requestRefund(req(placed.id, 2000, key));
    expect(b.refund.id).toBe(a.refund.id);
    expect(b.replay).toBe(true);
    expect(refundFor(pay.id)).toHaveLength(1);
    await expect(h.refunds.requestRefund(req(placed.id, 2500, key))).rejects.toBeInstanceOf(ConflictException);
  });

  it("5 simultaneous requests with one key create one refund and one provider call", async () => {
    const { placed, pay } = await h.paidOrder();
    const key = randomUUID();
    const results = await Promise.all(Array.from({ length: 5 }, () => h.refunds.requestRefund(req(placed.id, 1500, key))));
    expect(new Set(results.map((r) => r.refund.id)).size).toBe(1);
    expect(await h.prisma.refund.count({ where: { orderId: placed.id } })).toBe(1);
    expect(refundFor(pay.id)).toHaveLength(1);
  });

  it("two different simultaneous refunds can never exceed the amount paid", async () => {
    const { placed } = await h.paidOrder(); // 16000
    const results = await Promise.allSettled([h.refunds.requestRefund(req(placed.id, 9600)), h.refunds.requestRefund(req(placed.id, 9600))]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    const sum = await h.prisma.refund.aggregate({ _sum: { amount: true }, where: { orderId: placed.id, status: { in: ["REQUESTED", "PROCESSED"] } } });
    expect(sum._sum.amount).toBeLessThanOrEqual(16000);
  });

  it("refuses more than the remaining balance, zero/negative amounts, and unpaid orders", async () => {
    const { placed } = await h.paidOrder();
    await h.refunds.requestRefund(req(placed.id, 10000));
    await expect(h.refunds.requestRefund(req(placed.id, 6001))).rejects.toBeInstanceOf(BadRequestException);
    await expect(h.refunds.requestRefund(req(placed.id, 0))).rejects.toBeInstanceOf(BadRequestException);
    await expect(h.refunds.requestRefund(req(placed.id, -5))).rejects.toBeInstanceOf(BadRequestException);

    const unpaid = await h.checkout(await h.newCustomer());
    await expect(h.refunds.requestRefund(req(unpaid.id, 100))).rejects.toBeInstanceOf(BadRequestException);
  });

  it("a FULL refund by staff cancels unshipped jobs and the order, so nothing is printed or shipped after the money goes back", async () => {
    const { placed } = await h.paidOrder(await h.newCustomer({ items: 2 }));
    expect(await h.jobCount(placed.id)).toBe(2);
    await h.prisma.productionJob.updateMany({ where: { orderItem: { orderId: placed.id } }, data: { status: "PRINTING" } });
    await h.refunds.requestRefund(req(placed.id, placed.total));
    expect(await h.prisma.productionJob.count({ where: { orderItem: { orderId: placed.id }, status: "CANCELLED" } })).toBe(2);
    const order = await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } });
    expect(order).toMatchObject({ status: "CANCELLED", cancelReason: "refunded" });
  });

  it("a full refund never cancels a job that already shipped", async () => {
    const { placed } = await h.paidOrder(await h.newCustomer({ items: 2 }));
    const [shipped] = await h.prisma.productionJob.findMany({ where: { orderItem: { orderId: placed.id } } });
    await h.prisma.productionJob.update({ where: { id: shipped!.id }, data: { status: "SHIPPED" } });
    await h.refunds.requestRefund(req(placed.id, placed.total));
    expect((await h.prisma.productionJob.findUniqueOrThrow({ where: { id: shipped!.id } })).status).toBe("SHIPPED");
    expect(await h.prisma.productionJob.count({ where: { orderItem: { orderId: placed.id }, status: "CANCELLED" } })).toBe(1);
    expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).not.toBe("CANCELLED");
  });

  it("a refund and a production change on the same order are serialised by the order lock", async () => {
    const { placed } = await h.paidOrder();
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    let lockTaken!: () => void;
    const taken = new Promise<void>((r) => (lockTaken = r));
    // A "printer" transaction holds the order lock (as production transitions do).
    const printer = h.prisma.$transaction(async (tx) => {
      await lockOrder(tx, placed.id);
      lockTaken();
      await held;
    });
    await taken;
    let refundDone = false;
    const refund = h.refunds.requestRefund(req(placed.id, 16000)).then(() => { refundDone = true; });
    await new Promise((r) => setTimeout(r, 400));
    expect(refundDone).toBe(false); // the refund waits for the printer
    release();
    await printer;
    await refund;
    expect(refundDone).toBe(true);
  });

  it("a provider rejection marks the refund FAILED and releases the reservation", async () => {
    const { placed } = await h.paidOrder();
    h.gateway.failNext("createRefund", "rejected");
    const { refund } = await h.refunds.requestRefund(req(placed.id, 5000));
    expect(refund.status).toBe("FAILED");
    expect(refund.failureReason).toMatch(/rejected/i);
    await expect(h.refunds.requestRefund(req(placed.id, 16000))).resolves.toBeDefined();
  });

  it("an unknown provider outcome stays REQUESTED and is NOT sent a second time immediately", async () => {
    const { placed, pay } = await h.paidOrder();
    h.gateway.failNext("createRefund", "unavailable");
    const { refund } = await h.refunds.requestRefund(req(placed.id, 5000));
    expect(refund.status).toBe("REQUESTED");
    expect(refund.providerRefundId).toBeNull();
    const again = await h.refunds.dispatch(refund.id); // claim is held: no second send
    expect(again.status).toBe("REQUESTED");
    expect(refundFor(pay.id)).toHaveLength(0);
  });

  it("reconciliation adopts a refund that Razorpay accepted although our response was lost (looked up by receipt)", async () => {
    const { placed, pay } = await h.paidOrder();
    h.gateway.failNext("createRefund", "unavailable");
    const { refund } = await h.refunds.requestRefund(req(placed.id, 5000));
    h.gateway.refunds.push({ id: `rfnd_LOST${randomUUID().slice(0, 6).replace(/-/g, "x")}`, payment_id: pay.id, amount: 5000, status: "processed", receipt: refund.id, notes: { refundId: refund.id } });
    await h.prisma.$executeRaw`UPDATE "Refund" SET "updatedAt" = (now() AT TIME ZONE 'UTC') - interval '5 minutes' WHERE "id" = ${refund.id}`;
    await h.refunds.reconcilePending(5000);
    const after = await h.prisma.refund.findUniqueOrThrow({ where: { id: refund.id } });
    expect(after.status).toBe("PROCESSED");
    expect(after.providerRefundId).toMatch(/^rfnd_LOST/);
    expect(refundFor(pay.id)).toHaveLength(1); // still just the one that "already existed"
  });

  it("reconciliation re-sends only when Razorpay has no such refund AND the unconfirmed attempt is old", async () => {
    const { placed, pay } = await h.paidOrder();
    h.gateway.failNext("createRefund", "unavailable");
    const { refund } = await h.refunds.requestRefund(req(placed.id, 5000));
    await h.prisma.$executeRaw`UPDATE "Refund" SET "updatedAt" = (now() AT TIME ZONE 'UTC') - interval '5 minutes' WHERE "id" = ${refund.id}`;
    await h.refunds.reconcilePending(5000);
    expect(refundFor(pay.id)).toHaveLength(0); // too recent to repeat

    await h.prisma.$executeRaw`UPDATE "Refund" SET "updatedAt" = (now() AT TIME ZONE 'UTC') - interval '30 minutes' WHERE "id" = ${refund.id}`;
    await h.refunds.reconcilePending(5000);
    expect(refundFor(pay.id)).toHaveLength(1);
    expect((await h.prisma.refund.findUniqueOrThrow({ where: { id: refund.id } })).providerRefundId).toMatch(/^rfnd_/);
  });

  it("a refund made in the Razorpay dashboard is recorded once, so our books match reality", async () => {
    const { placed, pay } = await h.paidOrder();
    const rid = `rfnd_DASH${randomUUID().slice(0, 6).replace(/-/g, "x")}`;
    const evt = { id: rid, payment_id: pay.id, amount: 2000, status: "processed" };
    await h.deliver(h.webhookRequest("refund.processed", { refund: evt }));
    await h.deliver(h.webhookRequest("refund.processed", { refund: evt })); // new event id, same refund
    const rows = await h.prisma.refund.findMany({ where: { orderId: placed.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ source: "provider_dashboard", status: "PROCESSED", providerRefundId: rid, requesterId: null });
  });

  it("refunds of the old fake test payments are bookkeeping only: no provider call, never pretend otherwise", async () => {
    const restore = h.useFakeProvider();
    try {
      const c = await h.newCustomer();
      const placed = await h.checkout(c);
      await h.orders.payTest(c.ctx, placed.id, "127.0.0.1");
      const before = h.gateway.count("createRefund");
      const { refund } = await h.refunds.requestRefund(req(placed.id, 1000));
      expect(refund).toMatchObject({ status: "PROCESSED", provider: "test" });
      expect(h.gateway.count("createRefund")).toBe(before);
    } finally {
      restore();
    }
  });
});
