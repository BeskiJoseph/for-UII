import { randomUUID } from "node:crypto";
import { AuditService } from "../../common/audit.service.js";
import type { AuthContext } from "../../common/auth.types.js";
import { RateLimiter } from "../../common/rate-limiter.service.js";
import { OrdersController } from "../../commerce/orders.controller.js";
import { config } from "../../config.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { resetPaymentConfigForTests } from "../payment-config.js";
import { PaymentSweeper } from "../payment-sweeper.js";
import { PaymentsService } from "../payments.service.js";
import { RefundsService } from "../refunds.service.js";
import { signCheckout, signWebhookBody } from "../razorpay-signature.js";
import { WebhookService } from "../webhook.service.js";
import { FakeGateway } from "./fake-gateway.js";

export const TEST_DB = process.env.TEST_DATABASE_URL;
/** DB-backed specs are skipped unless TEST_DATABASE_URL points at a disposable database with "test" in its name. */
export const dbEnabled = !!TEST_DB && /test/i.test(new URL(TEST_DB).pathname);

export const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET!;
export const WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET!;

export type Harness = Awaited<ReturnType<typeof createHarness>>;

export async function createHarness() {
  if (!dbEnabled) throw new Error("Refusing to run: TEST_DATABASE_URL must be set and its database name must contain 'test'.");
  resetPaymentConfigForTests();
  const prisma = new PrismaService();
  await prisma.$connect();
  const gateway = new FakeGateway();
  const audit = new AuditService(prisma);
  const limiter = new RateLimiter();
  const refunds = new RefundsService(prisma, gateway, audit);
  const payments = new PaymentsService(prisma, gateway, audit, refunds, limiter);
  const webhooks = new WebhookService(prisma, payments, refunds);
  const sweeper = new PaymentSweeper(prisma, payments, refunds, audit);
  const orders = new OrdersController(prisma, audit, limiter, payments);

  // One catalogue for all tests: a card, its paper, and the production settings row.
  const slug = `test-card-${randomUUID().slice(0, 8)}`;
  await prisma.material.upsert({ where: { name: "Matte" }, update: {}, create: { name: "Matte" } });
  const product = await prisma.product.create({
    data: {
      slug, name: "Test card", blurb: "Test", flatW: 100, flatH: 150, panels: ["front"], papers: ["Matte"], finishes: ["Gloss"],
      prices: { US: { amount: 900, currency: "USD" } },
    },
  });

  async function newCustomer(opts: { quantity?: number; items?: number } = {}) {
    const email = `c-${randomUUID()}@payments.test`;
    const user = await prisma.user.create({ data: { email, name: "Test Customer", passwordHash: "x", role: "CUSTOMER" } });
    const ctx: AuthContext = {
      user: { id: user.id, email, name: user.name, role: "CUSTOMER", mfaEnabled: false, mustChangePassword: false },
      sessionId: "s", audience: "shop", mfaVerified: true,
    };
    const designIds: string[] = [];
    for (let i = 0; i < (opts.items ?? 1); i++) {
      const design = await prisma.design.create({ data: { userId: user.id, productId: product.id, document: {}, panelFiles: { front: `designs/${randomUUID()}/front.png` } } });
      designIds.push(design.id);
      await prisma.cartItem.create({ data: { userId: user.id, productId: product.id, designId: design.id, paper: "Matte", finish: "Gloss", tier: "GENERAL", quantity: opts.quantity ?? 2 } });
    }
    return { user, ctx, designIds };
  }

  const addressBody = (o: Record<string, string> = {}) => ({
    name: "Test Person", line1: "12 Test Street", city: "Toronto", region: "Ontario", postalCode: "M5V 2T6", country: "Canada", phone: "", ...o,
  });

  type Customer = Awaited<ReturnType<typeof newCustomer>>;
  const checkout = (c: Customer, body: Record<string, string> = {}) => orders.checkout(c.ctx, addressBody(body), "127.0.0.1");

  /** Customer completes a Razorpay payment for a checkout response and the browser calls back. */
  function browserCallback(razorpayOrderId: string, paymentId: string) {
    return { razorpay_order_id: razorpayOrderId, razorpay_payment_id: paymentId, razorpay_signature: signCheckout(razorpayOrderId, paymentId, KEY_SECRET) };
  }

  function webhookRequest(event: string, entity: { payment?: object; refund?: object; order?: object }, eventId = `evt_${randomUUID()}`) {
    const payload: Record<string, unknown> = { entity: "event", event, contains: Object.keys(entity), payload: {} };
    for (const [k, v] of Object.entries(entity)) (payload.payload as Record<string, unknown>)[k] = { entity: v };
    // Pretty-printed with odd spacing on purpose: the signature must be checked against these exact bytes.
    const raw = Buffer.from(JSON.stringify(payload, null, 3) + "\n");
    return { raw, signature: signWebhookBody(raw, WEBHOOK_SECRET), eventId };
  }

  const deliver = (req: ReturnType<typeof webhookRequest>) => webhooks.handle(req.raw, req.signature, req.eventId);

  async function jobCount(orderId: string) {
    return prisma.productionJob.count({ where: { orderItem: { orderId } } });
  }

  /** Runs the whole happy path and returns the paid order, for tests that start from "already paid". */
  async function paidOrder(c?: Customer) {
    const customer = c ?? (await newCustomer());
    const placed = await checkout(customer);
    if (placed.payment.provider !== "razorpay") throw new Error("expected a Razorpay session");
    const pay = gateway.pay(placed.payment.razorpayOrderId);
    const r = await payments.confirmFromBrowser(customer.user.id, placed.id, browserCallback(placed.payment.razorpayOrderId, pay.id));
    if (r.status !== "paid") throw new Error(`setup failed: ${r.status}`);
    return { customer, placed, pay };
  }

  function useFakeProvider() {
    const prev = { p: config.PAYMENT_PROVIDER, a: config.ALLOW_FAKE_PAYMENTS };
    config.PAYMENT_PROVIDER = "fake";
    config.ALLOW_FAKE_PAYMENTS = "true";
    resetPaymentConfigForTests();
    return () => {
      config.PAYMENT_PROVIDER = prev.p;
      config.ALLOW_FAKE_PAYMENTS = prev.a;
      resetPaymentConfigForTests();
    };
  }

  return {
    prisma, gateway, audit, limiter, refunds, payments, webhooks, sweeper, orders, product,
    newCustomer, checkout, browserCallback, webhookRequest, deliver, jobCount, paidOrder, useFakeProvider,
    close: () => prisma.$disconnect(),
  };
}
