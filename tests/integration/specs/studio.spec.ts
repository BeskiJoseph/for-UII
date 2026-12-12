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
const png = (w = 120, h = 160, color = "#336699") =>
  sharp({ create: { width: w, height: h, channels: 3, background: color } }).png().toBuffer();
const jpg = (w = 120, h = 160) =>
  sharp({ create: { width: w, height: h, channels: 3, background: "#aa5533" } }).jpeg().toBuffer();
const pdf = (pages: number): Promise<Buffer> =>
  new Promise((resolve) => {
    const doc = new PDFDocument({ autoFirstPage: false, margin: 0 });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    for (let i = 0; i < pages; i++) {
      doc.addPage({ size: [300, 420], margin: 0 });
      doc.rect(0, 0, 300, 420).fill(i % 2 ? "#996633" : "#336699");
    }
    doc.end();
  });

type Role = "ADMIN" | "DESIGNER" | "PRODUCTION";
async function makeStaff(role: Role): Promise<Client> {
  const secret = generateSecret();
  const email = `studio-${role.toLowerCase()}-${run}-${Math.random().toString(36).slice(2, 7)}@test.local`;
  await prisma.user.create({
    data: { email, name: `${role} tester`, role, passwordHash: await hashPassword(PASSWORD), mfaEnabled: true, mfaSecret: encrypt(secret) },
  });
  const c = new Client(ADMIN_ORIGIN);
  await c.post("/staff/auth/login", { email, password: PASSWORD });
  await c.post("/staff/auth/mfa/verify", { code: await generate({ secret }) });
  return c;
}
const meId = async (c: Client) => (await c.get("/staff/auth/me")).body.user.id as string;

let owner: Client; // ADMIN: sees and manages every design
let designer: Client;
let designer2: Client;
let production: Client; // not a studio role
let productId: string;
let panels: string[];

/** A canvas with one text, one fixed shape and one editable text area, the way the studio saves it. */
const documentFor = (panelIds: string[]) =>
  Object.fromEntries(
    panelIds.map((p) => [p, { bg: "#fbf7f1", objects: [{ type: "Textbox", text: "Happy Birthday", left: 40, top: 60, data: { editable: "text" } }] }]),
  );
const regionsFor = (panelIds: string[]) =>
  Object.fromEntries(
    panelIds.map((p) => [p, [{ id: "r1", type: "text", x: 40, y: 60, width: 300, height: 60, label: "Greeting", maxChars: 40, defaultFontFamily: "Playfair Display", defaultFontSize: 36, defaultColor: "#1f2430", align: "center" }]]),
  );

/** Makes a design as `who`, fully saved with finished backgrounds, ready to publish. */
async function finishedDesign(who: Client, name: string) {
  const created = await who.post("/admin/layouts", { productId, name });
  expect(created.status).toBe(201);
  const id = created.body.id as string;
  expect((await who.put(`/admin/layouts/${id}/design`, { name, document: documentFor(panels), regions: regionsFor(panels) })).status).toBe(200);
  for (const p of panels) {
    expect((await who.upload("PUT", `/admin/layouts/${id}/background/${p}`, await png(), "bg.png", "image/png")).status).toBe(200);
  }
  return id;
}

/** Takes a finished design all the way to live: submit, admin approves, admin prices, admin publishes. */
async function goLive(id: string, author: Client = designer) {
  expect((await author.post(`/admin/layouts/${id}/submit`, {})).status).toBe(200);
  expect((await owner.post(`/admin/layouts/${id}/review`, { decision: "approve" })).status).toBe(200);
  expect((await owner.put(`/admin/layouts/${id}/price`, { IN: { amount: 9900 }, CA: { amount: 450 } })).status).toBe(200);
  expect((await owner.post(`/admin/layouts/${id}/publish`, {})).status).toBe(200);
}

beforeAll(async () => {
  const product = await prisma.product.findFirstOrThrow({ where: { enabled: true } });
  productId = product.id;
  panels = product.panels;
  owner = await makeStaff("ADMIN");
  designer = await makeStaff("DESIGNER");
  designer2 = await makeStaff("DESIGNER");
  production = await makeStaff("PRODUCTION");
}, 60_000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe("Studio: a designer works only on their own designs", () => {
  it("creates a design, saves the canvas, and reopens it exactly as saved", async () => {
    const created = await designer.post("/admin/layouts", { productId, name: `Spring florals ${run}` });
    expect(created.status).toBe(201);
    expect(created.body.enabled).toBe(false);
    expect(created.body.author.id).toBe(await meId(designer));
    const id = created.body.id as string;

    const doc = documentFor(panels);
    const regions = regionsFor(panels);
    const saved = await designer.put(`/admin/layouts/${id}/design`, { name: `Spring florals v2 ${run}`, document: doc, regions });
    expect(saved.status).toBe(200);

    const reopened = (await designer.get(`/admin/layouts/${id}`)).body;
    expect(reopened.name).toBe(`Spring florals v2 ${run}`);
    expect(reopened.document).toEqual(doc);
    expect(reopened.regions[panels[0]!][0].label).toBe("Greeting");
    expect(reopened.regions[panels[0]!][0].align).toBe("center");
  });

  it("rejects a save for a panel the card does not have, and duplicate area ids", async () => {
    const id = (await designer.post("/admin/layouts", { productId, name: `Bad saves ${run}` })).body.id as string;
    const bogus = await designer.put(`/admin/layouts/${id}/design`, { name: "Bad saves", document: { "no-such-panel": { bg: "#ffffff", objects: [] } }, regions: {} });
    expect(bogus.status).toBe(400);
    const r = { id: "same", type: "text", x: 1, y: 1, width: 10, height: 10, label: "A" };
    const dup = await designer.put(`/admin/layouts/${id}/design`, { name: "Bad saves", document: {}, regions: { [panels[0]!]: [r, r] } });
    expect(dup.status).toBe(400);
    const badColour = await designer.put(`/admin/layouts/${id}/design`, { name: "Bad saves", document: { [panels[0]!]: { bg: "red", objects: [] } }, regions: {} });
    expect(badColour.status).toBe(400);
  });

  it("keeps designers apart: nobody sees or touches another designer's work", async () => {
    const id = await finishedDesign(designer, `Private ${run}`);
    expect((await designer2.get(`/admin/layouts/${id}`)).status).toBe(404);
    expect((await designer2.put(`/admin/layouts/${id}/design`, { name: "Hijack", document: {}, regions: {} })).status).toBe(404);
    expect((await designer2.del(`/admin/layouts/${id}`)).status).toBe(404);
    expect((await designer2.get("/admin/layouts")).body.some((d: any) => d.id === id)).toBe(false);
    expect((await designer.get("/admin/layouts")).body.some((d: any) => d.id === id)).toBe(true);
    // The admin sees everything.
    expect((await owner.get(`/admin/layouts/${id}`)).status).toBe(200);
    expect((await owner.get("/admin/layouts")).body.some((d: any) => d.id === id)).toBe(true);
    // Production staff cannot open the studio at all.
    expect((await production.get("/admin/layouts")).status).toBe(403);
  });
});

describe("Studio: uploading artwork and photos", () => {
  it("accepts PDF, JPG and PNG artwork for a panel and serves it back", async () => {
    const id = (await designer.post("/admin/layouts", { productId, name: `Artwork ${run}` })).body.id as string;
    const p = panels[0]!;

    expect((await designer.upload("PUT", `/admin/layouts/${id}/art/${p}`, await png(), "a.png", "image/png")).status).toBe(200);
    expect((await designer.upload("PUT", `/admin/layouts/${id}/art/${p}`, await jpg(), "a.jpg", "image/jpeg")).status).toBe(200);
    expect((await designer.upload("PUT", `/admin/layouts/${id}/art/${p}`, await pdf(1), "a.pdf", "application/pdf")).status).toBe(200);

    const served = await fetch(`http://localhost:4000/v1/layouts/${id}/panels/${p}/art?w=300`);
    expect(served.status).toBe(200);
    expect(served.headers.get("content-type")).toBe("image/png");
    expect((await sharp(Buffer.from(await served.arrayBuffer())).metadata()).width).toBe(300);

    // Text files and corrupt files are refused with a clear message.
    const bad = await designer.upload("PUT", `/admin/layouts/${id}/art/${p}`, Buffer.from("not an image at all"), "x.txt", "text/plain");
    expect(bad.status).toBe(400);
    expect(bad.body.message).toMatch(/JPG, PNG or PDF/);

    // Removing it makes it disappear.
    expect((await designer.del(`/admin/layouts/${id}/art/${p}`)).status).toBe(200);
    expect((await fetch(`http://localhost:4000/v1/layouts/${id}/panels/${p}/art`)).status).toBe(404);
    expect((await designer.get(`/admin/layouts/${id}`)).body.artFiles[p]).toBeUndefined();
  });

  it("a multi-page PDF fills the panels in order, and too many pages are refused", async () => {
    const id = (await designer.post("/admin/layouts", { productId, name: `Multi-page ${run}` })).body.id as string;
    const ok = await designer.upload("POST", `/admin/layouts/${id}/art-pdf`, await pdf(panels.length), "all.pdf", "application/pdf");
    expect(ok.status).toBe(200);
    expect(ok.body.panels).toEqual(panels);
    const tooMany = await designer.upload("POST", `/admin/layouts/${id}/art-pdf`, await pdf(panels.length + 1), "many.pdf", "application/pdf");
    expect(tooMany.status).toBe(400);
  });

  it("stores photos placed on the canvas, serves them, and refuses non-photos", async () => {
    const id = (await designer.post("/admin/layouts", { productId, name: `Photos ${run}` })).body.id as string;
    const up = await designer.upload("POST", `/admin/layouts/${id}/assets`, await jpg(3000, 2000), "photo.jpg", "image/jpeg");
    expect(up.status).toBe(201);
    const served = await fetch(`http://localhost:4000/v1/layouts/${id}/assets/${up.body.name}`);
    expect(served.status).toBe(200);
    const meta = await sharp(Buffer.from(await served.arrayBuffer())).metadata();
    expect(Math.max(meta.width!, meta.height!)).toBeLessThanOrEqual(2400); // big photos are shrunk
    expect((await fetch(`http://localhost:4000/v1/layouts/${id}/assets/not-a-uuid`)).status).toBe(404);
    expect((await designer.upload("POST", `/admin/layouts/${id}/assets`, await pdf(1), "x.pdf", "application/pdf")).status).toBe(400);
    expect((await designer2.upload("POST", `/admin/layouts/${id}/assets`, await png(), "x.png", "image/png")).status).toBe(404);
  });
});

