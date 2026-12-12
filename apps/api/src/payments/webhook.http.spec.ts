import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WebhooksController } from "./payments.controller.js";
import { signWebhookBody } from "./razorpay-signature.js";
import { createHarness, dbEnabled, WEBHOOK_SECRET, type Harness } from "./testing/harness.js";
import { WebhookService } from "./webhook.service.js";

/**
 * The webhook through a real Fastify + Nest HTTP stack, configured like main.ts (rawBody: true).
 * This proves the signature is checked against the exact bytes on the wire, and that status codes are exact.
 */
describe.skipIf(!dbEnabled)("POST /v1/webhooks/razorpay over HTTP", () => {
  let h: Harness;
  let app: NestFastifyApplication;

  beforeAll(async () => {
    h = await createHarness();
    @Module({ controllers: [WebhooksController], providers: [{ provide: WebhookService, useValue: h.webhooks }] })
    class WebhookTestModule {}
    app = await NestFactory.create<NestFastifyApplication>(WebhookTestModule, new FastifyAdapter(), { rawBody: true, logger: false });
    app.setGlobalPrefix("v1");
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });
  afterAll(async () => {
    await app?.close();
    await h?.close();
  });

  const post = (raw: string | Buffer, headers: Record<string, string>) =>
    app.inject({ method: "POST", url: "/v1/webhooks/razorpay", headers: { "content-type": "application/json", ...headers }, payload: raw });

  async function capturedBody() {
    const c = await h.newCustomer();
    const placed = await h.checkout(c);
    if (placed.payment.provider !== "razorpay") throw new Error("setup");
    const pay = h.gateway.pay(placed.payment.razorpayOrderId);
    // Deliberately awkward formatting: extra spaces, tabs, CRLF, key order. Re-serialising would change every byte.
    const raw = `{ "entity" :"event",\r\n\t"event":   "payment.captured",\r\n "payload":{"payment":{"entity":${JSON.stringify(pay)}}} }\r\n`;
    return { placed, raw, sig: signWebhookBody(raw, WEBHOOK_SECRET) };
  }

  it("verifies the signature against the exact raw bytes, returns 200, and fulfils once", async () => {
    const { placed, raw, sig } = await capturedBody();
    const res = await post(raw, { "x-razorpay-signature": sig, "x-razorpay-event-id": `evt_http_${placed.id}` });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "processed" });
    expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PAID");

    const again = await post(raw, { "x-razorpay-signature": sig, "x-razorpay-event-id": `evt_http_${placed.id}` });
    expect(again.statusCode).toBe(200);
    expect(again.json()).toEqual({ status: "duplicate" });
    expect(await h.jobCount(placed.id)).toBe(1);
  });

  it("returns 401 for a missing, wrong or tampered signature and changes nothing", async () => {
    const { placed, raw, sig } = await capturedBody();
    const id = { "x-razorpay-event-id": `evt_bad_${placed.id}` };
    expect((await post(raw, id)).statusCode).toBe(401);
    expect((await post(raw, { ...id, "x-razorpay-signature": "f".repeat(64) })).statusCode).toBe(401);
    expect((await post(raw.replace("captured", "captureD"), { ...id, "x-razorpay-signature": sig })).statusCode).toBe(401);
    // the signature of the compact re-serialisation is NOT valid for the original bytes
    const compact = JSON.stringify(JSON.parse(raw));
    expect((await post(raw, { ...id, "x-razorpay-signature": signWebhookBody(compact, WEBHOOK_SECRET) })).statusCode).toBe(401);
    expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PENDING_PAYMENT");
  });

  it("does not accept a payload signed with the Razorpay key secret instead of the webhook secret", async () => {
    const { raw } = await capturedBody();
    const res = await post(raw, { "x-razorpay-signature": signWebhookBody(raw, process.env.RAZORPAY_KEY_SECRET!), "x-razorpay-event-id": "evt_wrong_secret" });
    expect(res.statusCode).toBe(401);
  });

  it("rejects non-JSON content, empty bodies and oversized bodies without processing them", async () => {
    const empty = await app.inject({ method: "POST", url: "/v1/webhooks/razorpay", headers: { "x-razorpay-signature": "a".repeat(64) } });
    expect([400, 401, 415]).toContain(empty.statusCode);
    const text = await app.inject({ method: "POST", url: "/v1/webhooks/razorpay", headers: { "content-type": "text/plain", "x-razorpay-signature": "a".repeat(64) }, payload: "hello" });
    expect([400, 401, 415]).toContain(text.statusCode);
    const big = JSON.stringify({ event: "x", pad: "a".repeat(300 * 1024) });
    const res = await post(big, { "x-razorpay-signature": signWebhookBody(big, WEBHOOK_SECRET), "x-razorpay-event-id": "evt_big" });
    expect(res.statusCode).toBe(413);
  });

  it("answers 500 on an internal failure so Razorpay redelivers, and 200 once it works", async () => {
    const { placed, raw, sig } = await capturedBody();
    const headers = { "x-razorpay-signature": sig, "x-razorpay-event-id": `evt_retry_${placed.id}` };
    const original = h.payments.settle.bind(h.payments);
    let first = true;
    h.payments.settle = async (...a: Parameters<typeof original>) => {
      if (first) { first = false; throw new Error("boom"); }
      return original(...a);
    };
    try {
      expect((await post(raw, headers)).statusCode).toBe(500);
      expect((await post(raw, headers)).statusCode).toBe(200);
      expect((await h.prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status).toBe("PAID");
    } finally {
      h.payments.settle = original;
    }
  });
});
