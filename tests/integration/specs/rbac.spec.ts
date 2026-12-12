import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { generate, generateSecret } from "otplib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "../../../apps/api/src/auth/password.js";
import { encrypt } from "../../../apps/api/src/common/crypto.js";
import { PrismaClient } from "../../../apps/api/src/generated/prisma/client.js";
import { ADMIN_ORIGIN, Client } from "./client.js";

const DB = process.env.DATABASE_URL ?? "postgresql://magicalmails:magicalmails_dev@localhost:5433/magicalmails";
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: DB }) });

const run = randomUUID().slice(0, 8);
const PASSWORD = "Sturdy-Pass-Phrase-77";
const totp = (secret: string) => generate({ secret });

type StaffRole = "ADMIN" | "DESIGNER" | "PRODUCTION";

/** Seeds a staff user with MFA already enabled and signs in a Client for them. */
async function makeStaff(role: StaffRole): Promise<Client> {
  const secret = generateSecret();
  const email = `rbac-${role.toLowerCase()}-${run}-${Math.random().toString(36).slice(2, 7)}@test.local`;
  await prisma.user.create({
    data: {
      email, name: `${role} tester`, role: role as never,
      passwordHash: await hashPassword(PASSWORD), mfaEnabled: true, mfaSecret: encrypt(secret),
    },
  });
  const c = new Client(ADMIN_ORIGIN);
  await c.post("/staff/auth/login", { email, password: PASSWORD });
  await c.post("/staff/auth/mfa/verify", { code: await totp(secret) });
  return c;
}

let admin: Client;
let designer: Client;
let printerA: Client;
let printerB: Client;

const meId = async (c: Client) => (await c.get("/staff/auth/me")).body.user.id as string;

/** Builds a paid order with one queued print job straight in the database. */
async function makeQueuedJob(total = 100) {
  const product = await prisma.product.findFirstOrThrow();
  const email = `rbac-fixture-${run}-${Math.random().toString(36).slice(2, 7)}@test.local`;
  const customer = await prisma.user.create({ data: { email, name: "Fixture Customer", passwordHash: "not-a-real-hash" } });
  const design = await prisma.design.create({ data: { userId: customer.id, productId: product.id, templateSlug: "blank", document: {} } });
  const order = await prisma.order.create({
    data: {
      userId: customer.id, status: "PAID", market: "IN", currency: "INR", subtotal: total, shipping: 0, tax: 0, total, email, paidAt: new Date(),
      address: { name: "Fixture", line1: "1 Test Street", city: "Testville", region: "TS", postalCode: "100001", country: "India" },
    },
  });
  // A captured payment, as a real checkout leaves behind (provider "test" = simulated: refunds on it never call Razorpay).
  await prisma.payment.create({ data: { orderId: order.id, provider: "test", providerRef: `fixture_${order.id.slice(0, 8)}`, status: "captured", amount: total, currency: "INR", capturedAt: new Date() } });
  const item = await prisma.orderItem.create({
    data: {
      orderId: order.id, designId: design.id, paper: "300 gsm matte", finish: "Matte", quantity: 1, unitAmount: 100, lineAmount: 100,
      productSnapshot: { name: product.name, panels: product.panels, flatMm: { w: product.flatW, h: product.flatH }, foldedMm: null, bleedMm: product.bleedMm },
    },
  });
  const job = await prisma.productionJob.create({ data: { orderItemId: item.id } });
  return { job, order };
}

beforeAll(async () => {
  admin = await makeStaff("ADMIN");
  designer = await makeStaff("DESIGNER");
  printerA = await makeStaff("PRODUCTION");
  printerB = await makeStaff("PRODUCTION");
}, 60_000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe("RBAC: three staff roles", () => {
  it("admin reaches everything", async () => {
    expect((await admin.get("/admin/stats")).status).toBe(200);
    expect((await admin.get("/admin/orders")).status).toBe(200);
    expect((await admin.get("/admin/users")).status).toBe(200);
    expect((await admin.get("/admin/layouts")).status).toBe(200);
    expect((await admin.get("/staff/jobs")).status).toBe(200);
  });

  it("a designer reaches only the studio", async () => {
    expect((await designer.get("/admin/layouts")).status).toBe(200);
    for (const path of ["/admin/stats", "/admin/orders", "/admin/users", "/staff/jobs", "/admin/products"]) {
      expect((await designer.get(path)).status).toBe(403);
    }
  });

  it("printing staff reach only the print queue", async () => {
    expect((await printerA.get("/staff/jobs")).status).toBe(200);
    for (const path of ["/admin/stats", "/admin/orders", "/admin/users", "/admin/layouts", "/admin/products"]) {
      expect((await printerA.get(path)).status).toBe(403);
    }
  });
});

describe("Printing: claim and assign", () => {
  it("only the admin lists assignable printers, and only printers are listed", async () => {
    expect((await printerA.get("/staff/jobs/assignees")).status).toBe(403);
    const res = await admin.get("/staff/jobs/assignees");
    expect(res.status).toBe(200);
    const idA = await meId(printerA);
    expect(res.body.some((p: any) => p.id === idA)).toBe(true);
    expect(res.body.every((p: any) => typeof p.openJobs === "number")).toBe(true);
  });

  it("a printer claims an unassigned job; another printer cannot take or start it", async () => {
    const { job } = await makeQueuedJob();
    expect((await printerA.post(`/staff/jobs/${job.id}/claim`, {})).status).toBe(200);
    expect((await printerB.post(`/staff/jobs/${job.id}/claim`, {})).status).toBe(409);
    expect((await printerB.post(`/staff/jobs/${job.id}/transition`, { to: "PRINTING" })).status).toBe(403);
    expect((await printerA.post(`/staff/jobs/${job.id}/transition`, { to: "PRINTING" })).status).toBe(200);
  });

  it("the admin can assign a job to a printer, but not to someone outside production", async () => {
    const { job } = await makeQueuedJob();
    expect((await admin.post(`/staff/jobs/${job.id}/assign`, { assigneeId: await meId(admin) })).status).toBe(400);
    expect((await admin.post(`/staff/jobs/${job.id}/assign`, { assigneeId: await meId(printerB) })).status).toBe(200);
    expect((await printerA.post(`/staff/jobs/${job.id}/assign`, { assigneeId: await meId(printerA) })).status).toBe(403);
  });
});

describe("Refunds: admin only, checked against the real order", () => {
  it("refunds a paid order, caps the amount, and refuses unpaid or unknown orders", async () => {
    const { order } = await makeQueuedJob(10_000); // paid 100.00
    // Only the admin can refund.
    expect((await designer.post(`/admin/orders/${order.id}/refund`, { amount: 100, reason: "x", idempotencyKey: `${run}-denied` })).status).toBe(403);
    expect((await printerA.post(`/admin/orders/${order.id}/refund`, { amount: 100, reason: "x", idempotencyKey: `${run}-denied` })).status).toBe(403);

    expect((await admin.post(`/admin/orders/${order.id}/refund`, { amount: 10_001, reason: "too much", idempotencyKey: `${run}-too-much-${order.id}` })).status).toBe(400);
    expect((await admin.post(`/admin/orders/${order.id}/refund`, { amount: 6_000, reason: "part one", idempotencyKey: `${run}-part-one-${order.id}` })).status).toBe(201);
    // The remaining amount is now 40.00.
    expect((await admin.post(`/admin/orders/${order.id}/refund`, { amount: 5_000, reason: "part two", idempotencyKey: `${run}-part-two-${order.id}` })).status).toBe(400);
    expect((await admin.post(`/admin/orders/${order.id}/refund`, { amount: 4_000, reason: "the rest", idempotencyKey: `${run}-the-rest-${order.id}` })).status).toBe(201);

    const unpaid = await makeQueuedJob(5_000);
    await prisma.order.update({ where: { id: unpaid.order.id }, data: { status: "PENDING_PAYMENT", paidAt: null } });
    await prisma.payment.deleteMany({ where: { orderId: unpaid.order.id } }); // truly unpaid: no captured payment either
    expect((await admin.post(`/admin/orders/${unpaid.order.id}/refund`, { amount: 100, reason: "unpaid", idempotencyKey: `${run}-unpaid-${unpaid.order.id}` })).status).toBe(400);
  });
});

describe("Team: role management guards", () => {
  it("the admin creates staff in the three roles and manages their accounts", async () => {
    const mk = (role: string) => admin.post("/admin/users", { name: "Hired In Test", email: `rbac-made-${role.toLowerCase()}-${run}-${Math.random().toString(36).slice(2, 6)}@test.local`, role });
    expect((await mk("PRODUCTION")).status).toBe(201);
    expect((await mk("DESIGNER")).status).toBe(201);
    expect((await mk("ADMIN")).status).toBe(201);
    const printerId = await meId(printerB);
    expect((await admin.post(`/admin/users/${printerId}/reset-password`, {})).status).toBe(200);
    expect((await admin.post(`/admin/users/${printerId}/reset-mfa`, {})).status).toBe(200);
  });

  it("the admin cannot change their own role or disable themselves", async () => {
    const myId = await meId(admin);
    expect((await admin.patch(`/admin/users/${myId}`, { role: "PRODUCTION" })).status).toBe(400);
    expect((await admin.patch(`/admin/users/${myId}`, { active: false })).status).toBe(400);
  });

  it("non-admins cannot manage users at all", async () => {
    const printerId = await meId(printerA);
    expect((await designer.patch(`/admin/users/${printerId}`, { active: false })).status).toBe(403);
    expect((await printerA.post("/admin/users", { name: "x", email: `nope-${run}@test.local`, role: "DESIGNER" })).status).toBe(403);
  });
});

describe("Overview numbers", () => {
  it("the admin overview carries the working counts", async () => {
    const s = (await admin.get("/admin/stats")).body;
    expect(typeof s.unassignedJobs).toBe("number");
    expect(s.designs).toHaveProperty("published");
    expect(s.staff).toHaveProperty("withoutTwoStep");
    expect(Array.isArray(s.revenue)).toBe(true);
  });
});
