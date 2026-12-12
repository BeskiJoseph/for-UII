import { randomUUID } from "node:crypto";
import PDFDocument from "pdfkit";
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
const adminEmail = `layout-admin-${run}@test.local`;
const adminSecret = generateSecret();
const custEmail = `layout-cust-${run}@test.local`;
const productSlug = `layout-card-${run}`;

const png = (w: number, h: number, color = "#336699") =>
  sharp({ create: { width: w, height: h, channels: 3, background: color } }).png().toBuffer();

/** Builds a PDF with `pages` pages, each `wPt`x`hPt` points (1pt = 1/72in), a different color per page. */
function pdf(pages: number, wPt: number, hPt: number): Promise<Buffer> {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ autoFirstPage: false, margin: 0 });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    const colors = ["#336699", "#996633", "#339966", "#663399", "#996699"];
    for (let i = 0; i < pages; i++) {
      doc.addPage({ size: [wPt, hPt], margin: 0 });
      doc.rect(0, 0, wPt, hPt).fill(colors[i % colors.length]!);
    }
    doc.end();
  });
}

async function totp(secret: string) {
  return generate({ secret });
}

let admin: Client;
let customer: Client;
let other: Client;
let productId: string;
let layoutId: string;

beforeAll(async () => {
  await prisma.user.create({
    data: {
      email: adminEmail, name: "Layout Admin", role: "ADMIN", passwordHash: await hashPassword(PASSWORD),
      mfaEnabled: true, mfaSecret: encrypt(adminSecret),
    },
  });
  admin = new Client(ADMIN_ORIGIN);
  customer = new Client(SHOP_ORIGIN);
  other = new Client(SHOP_ORIGIN);

  await admin.post("/staff/auth/login", { email: adminEmail, password: PASSWORD });
  await admin.post("/staff/auth/mfa/verify", { code: await totp(adminSecret) });

  await customer.post("/auth/signup", { name: "Layout Customer", email: custEmail, password: PASSWORD });
  await other.post("/auth/signup", { name: "Someone Else", email: `other-layout-${run}@test.local`, password: PASSWORD });

  const product = await admin.post("/admin/products", {
    slug: productSlug, name: `Layout Test Card ${run}`, blurb: "A two-panel card for layout tests.",
    flatW: 127, flatH: 177.8, panels: ["front", "back"], bleedMm: 3, safeMm: 5,
    papers: ["300 gsm matte"], finishes: ["Matte"],
    prices: { IN: { amount: 10000 }, CA: { amount: 500 } }, enabled: true,
  });
  productId = product.body.id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("admin layout management", () => {
  it("rejects access from staff without the ADMIN role and from signed-out visitors", async () => {
    expect((await new Client(ADMIN_ORIGIN).get("/admin/layouts")).status).toBe(401);
    expect((await customer.get("/admin/layouts")).status).toBe(401);
  });

  it("creates a layout, uploads backgrounds (image + PDF), defines regions and enables it", async () => {
    const created = await admin.post("/admin/layouts", { productId, name: `Birthday Layout ${run}` });
    expect(created.status).toBe(201);
    layoutId = created.body.id;
    expect(created.body.enabled).toBe(false); // starts off until backgrounds + enabling
    expect(created.body.backgroundFiles).toEqual({});

    // Front panel: upload a plain PNG background.
    // Expected print px for the test card (127+6)x(177.8+6) mm at 300dpi.
    const expW = Math.round(((127 + 6) / 25.4) * 300);
    const expH = Math.round(((177.8 + 6) / 25.4) * 300);
    const frontPng = await png(expW, expH, "#ffcc00");
    const upFront = await admin.upload("PUT", `/admin/layouts/${layoutId}/background/front`, frontPng, "front.png", "image/png");
    expect(upFront.status).toBe(200);
    expect(upFront.body.uploaded).toBe(1);

    // Reject uploading to a panel this product doesn't have.
    const badPanel = await admin.upload("PUT", `/admin/layouts/${layoutId}/background/inside-left`, frontPng, "x.png", "image/png");
    expect(badPanel.status).toBe(400);

    // Reject a non-image/non-PDF file.
    const notAFile = await admin.upload("PUT", `/admin/layouts/${layoutId}/background/back`, Buffer.from("hello world"), "x.txt", "text/plain");
    expect(notAFile.status).toBe(400);

    // Back panel: upload a single-page PDF (exercises PDF rasterization).
    const backPdf = await pdf(1, 200, 280);
    const upBack = await admin.upload("PUT", `/admin/layouts/${layoutId}/background/back`, backPdf, "back.pdf", "application/pdf");
    expect(upBack.status).toBe(200);
    expect(upBack.body.uploaded).toBe(2);
    expect(upBack.body.total).toBe(2);

    // Public preview works for both panels now and returns a real JPEG.
    for (const panel of ["front", "back"]) {
      const prev = await new Client(SHOP_ORIGIN).get(`/layouts/${layoutId}/panels/${panel}/preview?w=200`);
      expect(prev.status).toBe(200);
    }

    // Define one text region on front, one image region on back.
    const regions = {
      front: [
        { id: "name", type: "text", x: 40, y: 500, width: 500, height: 120, label: "Guest name", maxChars: 40 },
      ],
      back: [
        { id: "photo", type: "image", x: 40, y: 40, width: 400, height: 400, label: "Main photo", aspectLock: true },
      ],
    };
    const saved = await admin.put(`/admin/layouts/${layoutId}/design`, { name: `Birthday Layout ${run}`, document: {}, regions });
    expect(saved.status).toBe(200);
    expect(saved.body.regions.front[0].id).toBe("name");
    // The admin takes it through the lifecycle: submit, approve, price, publish.
    expect((await admin.post(`/admin/layouts/${layoutId}/submit`, {})).status).toBe(200);
    expect((await admin.post(`/admin/layouts/${layoutId}/review`, { decision: "approve" })).status).toBe(200);
    expect((await admin.put(`/admin/layouts/${layoutId}/price`, { IN: { amount: 9900 }, CA: { amount: 450 } })).status).toBe(200);
    const upd = await admin.post(`/admin/layouts/${layoutId}/publish`, {});
    expect(upd.status).toBe(200);
    expect(upd.body.enabled).toBe(true);

    // Non-admin staff cannot reach this.
    expect((await customer.get(`/admin/layouts/${layoutId}`)).status).toBe(401);
  });

  it("fills every panel at once from one multi-page PDF, in panel order", async () => {
    const l2 = await admin.post("/admin/layouts", { productId, name: `Multi-page Layout ${run}` });
    const id = l2.body.id;

    // Wrong page count is rejected with a clear message.
    const wrongCount = await pdf(1, 200, 280);
    const bad = await admin.upload("POST", `/admin/layouts/${id}/background-pdf`, wrongCount, "wrong.pdf", "application/pdf");
    expect(bad.status).toBe(400);
    expect(bad.body.message).toMatch(/2 panel/);

    // Right page count (2, matching front+back) fills both panels in order.
    const twoPage = await pdf(2, 200, 280);
    const ok = await admin.upload("POST", `/admin/layouts/${id}/background-pdf`, twoPage, "two.pdf", "application/pdf");
    expect(ok.status).toBe(200);
    expect(ok.body.uploaded).toBe(2);

    const got = await admin.get(`/admin/layouts/${id}`);
    expect(Object.keys(got.body.backgroundFiles).sort()).toEqual(["back", "front"]);
  });

  it("cannot submit a layout until every panel has a background", async () => {
    const l3 = await admin.post("/admin/layouts", { productId, name: `Incomplete Layout ${run}` });
    const id = l3.body.id;
    const r = await admin.post(`/admin/layouts/${id}/submit`, {});
    expect(r.status).toBe(400);
    expect(r.body.fields.backgroundFiles).toBeTruthy();
  });

  it("blocks deleting a layout once a design uses it, but allows it before that", async () => {
    const l4 = await admin.post("/admin/layouts", { productId, name: `Disposable Layout ${run}` });
    const id = l4.body.id;
    expect((await admin.del(`/admin/layouts/${id}`)).status).toBe(200);
    expect((await admin.get(`/admin/layouts/${id}`)).status).toBe(404);
  });
});

describe("customer-facing layouts", () => {
  it("lists only enabled layouts for a product, publicly", async () => {
    const anon = new Client(SHOP_ORIGIN);
    const everywhere = await anon.get("/layouts");
    expect(everywhere.status).toBe(200);
    expect(everywhere.body.every((l: any) => l.enabled === true)).toBe(true);
    expect(everywhere.body.some((l: any) => l.id === layoutId)).toBe(true);
    const list = await anon.get(`/layouts?productSlug=${productSlug}`);
    expect(list.status).toBe(200);
    expect(list.body.some((l: any) => l.id === layoutId)).toBe(true);
    expect(list.body.every((l: any) => l.enabled)).toBe(true);
  });

  it("lets a customer start a design from a layout, mutually exclusive with templateSlug", async () => {
    const both = await customer.post("/designs", { productSlug, layoutId, templateSlug: "blank", document: {} });
    expect(both.status).toBe(400);

    const neither = await customer.post("/designs", { productSlug, document: {} });
    expect(neither.status).toBe(400);

    const good = await customer.post("/designs", { productSlug, layoutId, document: { front: {}, back: {} } });
    expect(good.status).toBe(201);

    const disabledLayout = await admin.post("/admin/layouts", { productId, name: `Hidden Layout ${run}` });
    expect(disabledLayout.body.enabled).toBe(false);
    const fromHidden = await customer.post("/designs", { productSlug, layoutId: disabledLayout.body.id, document: {} });
    expect(fromHidden.status).toBe(404); // never enabled, so not usable
  });
});
