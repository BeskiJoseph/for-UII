import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { generate, generateSecret } from "otplib";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "../../../apps/api/src/auth/password.js";
import { encrypt } from "../../../apps/api/src/common/crypto.js";
import { PrismaClient } from "../../../apps/api/src/generated/prisma/client.js";
import { ADMIN_ORIGIN, Client, SHOP_ORIGIN } from "./client.js";

const DB = process.env.DATABASE_URL ?? "postgresql://magicalmails:magicalmails_dev@localhost:5433/magicalmails";
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: DB }) });

const run = randomUUID().slice(0, 8);
const PASSWORD = "Sturdy-Pass-Phrase-77";
const adminEmail = `admin-${run}@test.local`;
const adminSecret = generateSecret();

const png = (w: number, h: number) =>
  sharp({ create: { width: w, height: h, channels: 3, background: "#fbe9c8" } }).png().toBuffer();

async function totp(secret: string) {
  return generate({ secret });
}

let admin: Client;
let staff: Client;
let customer: Client;
let other: Client;
let ids: { staffId?: string; designId?: string; orderId?: string; jobId?: string } = {};
const staffEmail = `staff-${run}@test.local`;
const custEmail = `cust-${run}@test.local`;
const otherEmail = `other-${run}@test.local`;
const productSlug = `test-card-${run}`;

beforeAll(async () => {
  await prisma.user.create({
    data: {
      email: adminEmail, name: "Test Admin", role: "ADMIN", passwordHash: await hashPassword(PASSWORD),
      mfaEnabled: true, mfaSecret: encrypt(adminSecret),
    },
  });
  admin = new Client(ADMIN_ORIGIN);
  staff = new Client(ADMIN_ORIGIN);
  customer = new Client(SHOP_ORIGIN);
  other = new Client(SHOP_ORIGIN);
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("public catalogue", () => {
  it("serves card types and the production options from the database", async () => {
    const c = new Client(SHOP_ORIGIN);
    const p = await c.get("/products");
    expect(p.status).toBe(200);
    expect(p.body.length).toBeGreaterThanOrEqual(4);
    expect(p.body[0].prices.IN.currency).toBe("INR");
    const o = await c.get("/production-options");
    expect(o.status).toBe(200);
    expect(o.body.general.days).toBeGreaterThanOrEqual(1);
    // Public options never carry internal fields, and the old templates endpoint is gone.
    expect(o.body).not.toHaveProperty("premiumEnabled");
    expect((await c.get("/templates")).status).toBe(404);
  });
});

describe("customer accounts", () => {
  it("rejects protected routes when signed out", async () => {
    const c = new Client(SHOP_ORIGIN);
    expect((await c.get("/cart")).status).toBe(401);
    expect((await c.get("/me/orders")).status).toBe(401);
    expect((await c.get("/admin/stats")).status).toBe(401);
    expect((await c.get("/staff/jobs")).status).toBe(401);
  });

  it("validates sign-up and blocks duplicates", async () => {
    const c = new Client(SHOP_ORIGIN);
    const weak = await c.post("/auth/signup", { name: "Test Person", email: custEmail, password: "short" });
    expect(weak.status).toBe(400);
    expect(weak.body.fields.password).toBeTruthy();

    const ok = await customer.post("/auth/signup", { name: "Test Customer", email: custEmail, password: PASSWORD });
    expect(ok.status).toBe(201);
    expect(customer.hasCookie("pg_shop")).toBe(true);

    const me = await customer.get("/auth/me");
    expect(me.body.user.email).toBe(custEmail);
    expect(me.body.user.role).toBe("CUSTOMER");

    const dup = await new Client(SHOP_ORIGIN).post("/auth/signup", { name: "Again", email: custEmail, password: PASSWORD });
    expect(dup.status).toBe(409);

    await other.post("/auth/signup", { name: "Other Customer", email: otherEmail, password: PASSWORD });
  });

  it("logs in with the right password only", async () => {
    const c = new Client(SHOP_ORIGIN);
    expect((await c.post("/auth/login", { email: custEmail, password: "wrong-password-1" })).status).toBe(401);
    const ok = await c.post("/auth/login", { email: custEmail, password: PASSWORD });
    expect(ok.status).toBe(200);
    expect((await c.get("/auth/me")).status).toBe(200);
    expect((await c.post("/auth/logout")).status).toBe(200);
    expect((await c.get("/auth/me")).status).toBe(401);
  });

  it("blocks requests from unknown origins (CSRF)", async () => {
    const r = await customer.request("POST", "/cart", { designId: randomUUID(), paper: "x", finish: "y", quantity: 1 }, { origin: "http://evil.example" });
    expect(r.status).toBe(403);
  });

  it("keeps customers out of the staff app", async () => {
    const c = new Client(ADMIN_ORIGIN);
    const r = await c.post("/staff/auth/login", { email: custEmail, password: PASSWORD });
    expect(r.status).toBe(401);
    expect((await customer.get("/admin/stats")).status).toBe(401);
  });
});

describe("staff sign-in with mandatory two-step verification", () => {
  it("admin must pass MFA before reaching anything", async () => {
    const login = await admin.post("/staff/auth/login", { email: adminEmail, password: PASSWORD });
    expect(login.status).toBe(200);
    expect(login.body.next).toBe("mfa_verify");
    expect((await admin.get("/admin/stats")).status).toBe(401); // session exists but MFA not passed

    const bad = await admin.post("/staff/auth/mfa/verify", { code: "000000" });
    expect(bad.status).toBe(400);
    const good = await admin.post("/staff/auth/mfa/verify", { code: await totp(adminSecret) });
    expect(good.status).toBe(200);
    expect((await admin.get("/admin/stats")).status).toBe(200);
  });

  it("customers cannot use the shop cookie in the admin area and vice versa", async () => {
    const shopOnly = new Client(SHOP_ORIGIN);
    await shopOnly.post("/auth/login", { email: custEmail, password: PASSWORD });
    expect((await shopOnly.get("/staff/jobs")).status).toBe(401);
    expect((await admin.get("/cart")).status).toBe(401);
  });

  it("admin creates staff; staff must change password then enrol MFA", async () => {
    const created = await admin.post("/admin/users", { name: "Print Person", email: staffEmail, role: "PRODUCTION" });
    expect(created.status).toBe(201);
    ids.staffId = created.body.id;
    const temp = created.body.temporaryPassword as string;

    const login = await staff.post("/staff/auth/login", { email: staffEmail, password: temp });
    expect(login.body.next).toBe("change_password");
    expect((await staff.get("/staff/jobs")).status).toBe(403); // blocked until password is changed

    const weak = await staff.post("/staff/auth/change-password", { current: temp, next: "short" });
    expect(weak.status).toBe(400);
    const changed = await staff.post("/staff/auth/change-password", { current: temp, next: PASSWORD });
    expect(changed.status).toBe(200);

    const setup = await staff.post("/staff/auth/mfa/setup");
    expect(setup.status).toBe(200);
    expect(setup.body.qrDataUrl).toMatch(/^data:image\/png/);
    const enable = await staff.post("/staff/auth/mfa/enable", { code: await totp(setup.body.secret) });
    expect(enable.status).toBe(200);
    expect((await staff.get("/staff/jobs")).status).toBe(200);
    // Staff are not admins
    expect((await staff.get("/admin/stats")).status).toBe(403);
    expect((await staff.post("/admin/products", {})).status).toBe(403);
    expect((await staff.get("/admin/users")).status).toBe(403);
  });
});

describe("admin catalogue management", () => {
  const card = (paper: string, slug = productSlug) => ({
    slug, name: `Test Card ${run}`, blurb: "A card created by the admin test.",
    flatW: 127, flatH: 177.8, panels: ["front", "back"], bleedMm: 3, safeMm: 5,
    papers: [paper], finishes: ["Matte"],
    prices: { IN: { amount: 10000 }, CA: { amount: 500 } }, enabled: true,
  });

  it("a card type can only use papers from the materials list", async () => {
    const unknown = await admin.post("/admin/products", card(`Mystery stock ${run}`));
    expect(unknown.status).toBe(400);
    expect(unknown.body.fields.papers).toBeTruthy();

    const mat = await admin.post("/admin/materials", { name: `Test stock ${run}`, surcharge: { IN: { amount: 2500 }, CA: { amount: 100 } }, active: true });
    expect(mat.status).toBe(201);
    expect(mat.body.surcharge.IN).toMatchObject({ amount: 2500, currency: "INR" });

    const made = await admin.post("/admin/products", card(`Test stock ${run}`));
    expect(made.status).toBe(201);
    const list = await new Client(SHOP_ORIGIN).get("/products");
    expect(list.body.some((p: any) => p.slug === productSlug)).toBe(true);

    // In use: cannot be deleted or renamed, but can be turned off. A turned-off material is refused for new cards.
    const row = (await admin.get("/admin/materials")).body.find((m: any) => m.id === mat.body.id);
    expect(row.usedBy).toBe(1);
    expect((await admin.del(`/admin/materials/${mat.body.id}`)).status).toBe(409);
    expect((await admin.patch(`/admin/materials/${mat.body.id}`, { name: "Renamed", surcharge: mat.body.surcharge, active: true })).status).toBe(409);
    expect((await admin.patch(`/admin/materials/${mat.body.id}`, { name: mat.body.name, surcharge: mat.body.surcharge, active: false })).status).toBe(200);
    expect((await admin.post("/admin/products", card(`Test stock ${run}`, `${productSlug}-two`))).status).toBe(400);
    // The card that already had it keeps working when edited.
    expect((await admin.patch(`/admin/products/${made.body.id}`, card(`Test stock ${run}`))).status).toBe(200);
  });

  it("production settings round-trip, validate, and drive the public options", async () => {
    const bad = await admin.put("/admin/production-settings", { premiumEnabled: true, premiumFee: { IN: { amount: 100 }, CA: { amount: 5 } }, generalDays: 0, premiumDays: 2 });
    expect(bad.status).toBe(400);

    const ok = await admin.put("/admin/production-settings", { premiumEnabled: true, premiumFee: { IN: { amount: 15000 }, CA: { amount: 500 } }, generalDays: 6, premiumDays: 2 });
    expect(ok.status).toBe(200);
    const shop = new Client(SHOP_ORIGIN);
    const on = (await shop.get("/production-options")).body;
    expect(on.general.days).toBe(6);
    expect(on.premium.days).toBe(2);
    expect(on.premium.fee.IN).toMatchObject({ amount: 15000, currency: "INR" });

    await admin.put("/admin/production-settings", { premiumEnabled: false, premiumFee: { IN: { amount: 0 }, CA: { amount: 0 } }, generalDays: 5, premiumDays: 2 });
    expect((await shop.get("/production-options")).body.premium).toBeNull();
  });

  it("records the admin's changes in the audit history, and only the admin can read it", async () => {
    const rows = (await admin.get("/admin/audit?limit=100")).body as { action: string; actor: string }[];
    expect(rows.some((r) => r.action === "material.create")).toBe(true);
    expect(rows.some((r) => r.action === "production_settings.update")).toBe(true);
    expect((await staff.get("/admin/audit")).status).toBe(403);
    expect((await new Client(SHOP_ORIGIN).get("/admin/audit")).status).toBe(401);
  });
});

describe("order to print", () => {
  it("customer designs, orders, pays (test mode) and staff print it", async () => {
    // Create a design on the standard 5x7 card and upload both panels at 300 dpi.
    const products = (await customer.get("/products")).body as any[];
    const p = products.find((x) => x.slug === "classic-flat-5x7");
    const d = await customer.post("/designs", { productSlug: p.slug, templateSlug: "blank", document: { front: {}, back: {} } });
    expect(d.status).toBe(201);
    ids.designId = d.body.id;
    const { w, h } = d.body.expectedPx;

    // Wrong size is rejected
    const wrong = await customer.put(`/designs/${ids.designId}/panels/front`, new Uint8Array(await png(100, 100)));
    expect(wrong.status).toBe(400);
    for (const panel of ["front", "back"]) {
      const up = await customer.put(`/designs/${ids.designId}/panels/${panel}`, new Uint8Array(await png(w, h)));
      expect(up.status).toBe(200);
    }

    // Another customer cannot add or see it
    expect((await other.post("/cart", { designId: ids.designId, paper: "300 gsm matte", finish: "Matte", quantity: 1 })).status).toBe(404);
    expect((await other.get(`/designs/${ids.designId}/panels/front/preview`)).status).toBe(403);
    expect((await customer.get(`/designs/${ids.designId}/panels/front/preview`)).status).toBe(200);

    // Cart validation and quote (quantity discount)
    expect((await customer.post("/cart", { designId: ids.designId, paper: "gold leaf", finish: "Matte", quantity: 1 })).status).toBe(400);
    expect((await customer.post("/cart", { designId: ids.designId, paper: "300 gsm matte", finish: "Matte", quantity: 0 })).status).toBe(400);
    const add = await customer.post("/cart", { designId: ids.designId, paper: "300 gsm matte", finish: "Matte", quantity: 10 });
    expect(add.status).toBe(201);
    const cart = await customer.get("/cart?market=CA&region=ON");
    expect(cart.body.quote.discount).toBe(Math.round(cart.body.quote.subtotal * 0.1));
    expect(cart.body.quote.tax).toBeGreaterThan(0);

    // Checkout validates the address per country
    const badAddr = await customer.post("/checkout", { market: "CA", name: "Test", line1: "1 Main St", city: "Toronto", region: "ON", postalCode: "12345" });
    expect(badAddr.status).toBe(400);
    expect(badAddr.body.fields.postalCode).toBeTruthy();

    const co = await customer.post("/checkout", {
      market: "IN", name: "Asha Rao", line1: "12 MG Road", city: "Bengaluru", region: "Karnataka", postalCode: "560001",
    });
    expect(co.status).toBe(201);
    ids.orderId = co.body.id;
    expect(co.body.number).toMatch(/^PG-\d+$/);

    // Not yet in production
    const before = await staff.get("/staff/jobs");
    expect(before.body.some((j: any) => j.orderNumber === co.body.number)).toBe(false);

    // Other customers cannot pay for it
    expect((await other.post(`/orders/${ids.orderId}/pay-test`)).status).toBe(404);
    expect((await customer.post(`/orders/${ids.orderId}/pay-test`)).status).toBe(200);
    expect((await customer.post(`/orders/${ids.orderId}/pay-test`)).status).toBe(409); // not twice

    const order = await customer.get(`/me/orders/${ids.orderId}`);
    expect(order.body.status).toBe("PAID");
    expect(order.body.total).toBeGreaterThan(0);
    expect((await other.get(`/me/orders/${ids.orderId}`)).status).toBe(404);
    // Cart emptied
    expect((await customer.get("/cart?market=IN")).body.items).toHaveLength(0);

    // Staff see the job
    const jobs = await staff.get("/staff/jobs");
    const job = jobs.body.find((j: any) => j.orderNumber === co.body.number);
    expect(job.status).toBe("QUEUED");
    ids.jobId = job.id;
    const detail = await staff.get(`/staff/jobs/${ids.jobId}`);
    expect(detail.body.shipTo.city).toBe("Bengaluru");
    expect(JSON.stringify(detail.body)).not.toContain(custEmail); // staff do not get the customer's email

    // Print file
    const pdf = await staff.get(`/staff/jobs/${ids.jobId}/print.pdf`);
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get("content-type")).toContain("application/pdf");
    expect(Buffer.from(pdf.raw).subarray(0, 4).toString()).toBe("%PDF");
    expect((await customer.get(`/staff/jobs/${ids.jobId}/print.pdf`)).status).toBe(401);

    // State machine
    expect((await staff.post(`/staff/jobs/${ids.jobId}/transition`, { to: "SHIPPED" })).status).toBe(409); // cannot skip
    expect((await staff.post(`/staff/jobs/${ids.jobId}/transition`, { to: "PRINTING" })).status).toBe(200);
    expect((await customer.get(`/me/orders/${ids.orderId}`)).body.status).toBe("IN_PRODUCTION");
    expect((await staff.post(`/staff/jobs/${ids.jobId}/transition`, { to: "ON_HOLD" })).status).toBe(400); // needs a reason
    expect((await staff.post(`/staff/jobs/${ids.jobId}/transition`, { to: "QC_CHECK" })).status).toBe(200);
    expect((await staff.post(`/staff/jobs/${ids.jobId}/transition`, { to: "PACKED" })).status).toBe(200);
    expect((await staff.post(`/staff/jobs/${ids.jobId}/transition`, { to: "SHIPPED" })).status).toBe(400); // needs tracking
    expect((await staff.post(`/staff/jobs/${ids.jobId}/transition`, { to: "CANCELLED" })).status).toBe(409);
    const shipped = await staff.post(`/staff/jobs/${ids.jobId}/transition`, { to: "SHIPPED", carrier: "India Post", trackingNo: "EE123456789IN" });
    expect(shipped.status).toBe(200);

    const done = await customer.get(`/me/orders/${ids.orderId}`);
    expect(done.body.status).toBe("SHIPPED");
    expect(done.body.items[0].production.trackingNo).toBe("EE123456789IN");

    // Designs are frozen once ordered
    const frozen = await customer.put(`/designs/${ids.designId}/panels/front`, new Uint8Array(await png(w, h)));
    expect(frozen.status).toBe(409);
  });

  it("records an audit trail that only admins can read", async () => {
    const log = await admin.get("/admin/audit?limit=100");
    expect(log.status).toBe(200);
    const actions = log.body.map((r: any) => r.action);
    expect(actions).toEqual(expect.arrayContaining(["order.paid_test", "job.printing", "job.shipped", "printfile.download", "user.create"]));
    expect(JSON.stringify(log.body)).not.toMatch(/temporaryPassword|passwordHash/);
    expect((await staff.get("/admin/audit")).status).toBe(403);
  });

  it("lets an admin disable staff, which ends their session at once", async () => {
    expect((await admin.patch(`/admin/users/${ids.staffId}`, { active: false })).status).toBe(200);
    expect((await staff.get("/staff/jobs")).status).toBe(401);
    expect((await new Client(ADMIN_ORIGIN).post("/staff/auth/login", { email: staffEmail, password: PASSWORD })).status).toBe(401);
  });
});

describe("login lockout", () => {
  it("locks an account after repeated wrong passwords", async () => {
    const email = `lock-${run}@test.local`;
    await new Client(SHOP_ORIGIN).post("/auth/signup", { name: "Lock Me", email, password: PASSWORD });
    const c = new Client(SHOP_ORIGIN);
    for (let i = 0; i < 5; i++) await c.post("/auth/login", { email, password: "definitely-wrong-1" });
    const locked = await c.post("/auth/login", { email, password: PASSWORD });
    expect(locked.status).toBe(429);
  });
});
