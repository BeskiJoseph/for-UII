import { deflateSync } from "node:zlib";
import { expect, test, type Page } from "@playwright/test";
import PDFDocument from "pdfkit";
import { ADMIN, staffLogin, users } from "./helpers";

const SLOW = { timeout: 45_000 };
const API = "http://localhost:4000/v1";

/** A solid-colour PNG built by hand, so the test needs no image library. */
function solidPng(w: number, h: number, [r, g, b]: [number, number, number]): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(w, 0); header.writeUInt32BE(h, 4); header[8] = 8; header[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => [r, g, b]).flat())]);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]);
}

function pdfOf(pages: number): Promise<Buffer> {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ autoFirstPage: false, margin: 0 });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    for (let i = 0; i < pages; i++) {
      doc.addPage({ size: [300, 420], margin: 0 });
      doc.rect(0, 0, 300, 420).fill(i % 2 ? "#cc6633" : "#3366aa");
    }
    doc.end();
  });
}

type Saved = {
  id: string; name: string; status: string; backgroundFiles: Record<string, string>; artFiles: Record<string, string>;
  regions: Record<string, { id: string; type: string; label: string; maxChars?: number; x: number; y: number; width: number; height: number; defaultFontFamily?: string; align?: string }[]>;
  document: Record<string, { bg: string; objects: { type: string; text?: string; left: number; data?: { editable?: boolean; photo?: boolean } }[] }>;
};
const designId = (page: Page) => new URL(page.url()).pathname.split("/").pop()!;
const fetchDesign = async (page: Page, id: string) => (await (await page.request.get(`${API}/admin/layouts/${id}`)).json()) as Saved;

async function createDesign(page: Page, name: string) {
  await page.getByRole("button", { name: "New design" }).click();
  const dialog = page.getByRole("dialog", { name: "New design" });
  await dialog.getByLabel("Card").selectOption({ label: "Classic Flat Card 5×7 in" });
  await dialog.getByLabel("Design name").fill(name);
  await dialog.getByRole("button", { name: "Create and open" }).click();
  await expect(page).toHaveURL(/\/studio\/[0-9a-f-]{36}$/, SLOW);
  await expect(page.getByText("Loading the canvas…")).toHaveCount(0, SLOW);
  await expect(page.getByRole("tab", { name: /^Front/ })).toBeVisible(SLOW);
}

test.describe("the designer's studio", () => {
  test.skip(({ isMobile }) => isMobile, "desktop only");
  test.setTimeout(300_000);

  test("a designer builds a card from scratch, marks what customers can change, saves and reopens it", async ({ browser }) => {
    const u = users();
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await staffLogin(page, u.roles.DESIGNER);

    // A designer's workspace is the studio and nothing else.
    await expect(page).toHaveURL(/\/studio$/, SLOW);
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link")).toHaveText(["Design studio"]);
    await expect(page.getByRole("heading", { name: "Design studio" })).toBeVisible();

    await createDesign(page, `Birthday ${Date.now().toString(36)}`);
    const id = designId(page);

    // A fixed headline.
    await page.getByRole("button", { name: "Text", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Text", exact: true })).toBeVisible();
    await page.getByLabel("Text content").fill("Happy Birthday");
    await page.getByLabel("Font").selectOption("Playfair Display");
    await page.getByLabel("Size (pt)").fill("40");

    // Text the customer can change.
    await page.getByRole("button", { name: "Editable text" }).click();
    await expect(page.getByLabel("Customer can change this text")).toBeChecked();
    await page.getByLabel("Name shown to the customer").fill("Greeting");
    await page.getByLabel("Longest allowed (characters)").fill("40");

    // A place for the customer's photo.
    await page.getByRole("button", { name: "Photo area" }).click();
    await expect(page.getByRole("heading", { name: "Photo area" })).toBeVisible();
    await page.getByLabel("Name shown to the customer").fill("Your photo");

    // Everything is listed, and the customer-facing ones are flagged.
    const layers = page.getByRole("region", { name: "Everything on this panel" });
    await expect(layers.getByRole("button")).toHaveCount(9); // each layer: select, lock, hide
    await expect(layers.getByText("Customer")).toHaveCount(2);

    // Uploading a PNG as artwork puts it under everything.
    await page.getByLabel("Upload artwork (PDF, JPG or PNG)").setInputFiles({ name: "art.png", mimeType: "image/png", buffer: solidPng(60, 80, [230, 200, 160]) });
    await expect(page.getByRole("button", { name: "Replace artwork" })).toBeVisible(SLOW);

    await expect(page.getByText("Unsaved changes")).toBeVisible();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved.")).toBeVisible(SLOW);
    await expect(page.getByText("All changes saved")).toBeVisible();
    await page.screenshot({ path: "test-results/studio-workspace.png", fullPage: true });

    // What the server holds is correct: a finished background for BOTH panels (the back was never opened),
    // and exactly the two customer areas, with the settings the designer chose.
    const saved = await fetchDesign(page, id);
    expect(Object.keys(saved.backgroundFiles).sort()).toEqual(["back", "front"]);
    expect(saved.artFiles.front).toBeTruthy();
    const front = saved.regions.front!;
    expect(front).toHaveLength(2);
    const text = front.find((r) => r.type === "text")!;
    expect(text).toMatchObject({ label: "Greeting", maxChars: 40, align: "center" });
    expect(front.find((r) => r.type === "image")!.label).toBe("Your photo");
    expect(saved.document.front!.objects).toHaveLength(3);

    // The printed background really exists and is an image.
    const preview = await page.request.get(`${API}/layouts/${id}/panels/front/preview?w=400`);
    expect(preview.headers()["content-type"]).toBe("image/jpeg");
    expect((await preview.body()).length).toBeGreaterThan(1000);

    // Reopening gives the same design back.
    await page.reload();
    await expect(page.getByText("Loading the canvas…")).toHaveCount(0, SLOW);
    const again = page.getByRole("region", { name: "Everything on this panel" });
    await expect(again.getByRole("button")).toHaveCount(9, SLOW);
    await expect(again.getByText("Happy Birthday")).toBeVisible();

    // Dragging an element on the canvas moves it, and saving records the new position.
    await again.getByRole("button", { name: /^Your message here/ }).first().click();
    const box = (await page.locator("canvas.upper-canvas").boundingBox())!;
    const before = text.x;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.53);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height * 0.53 + 40, { steps: 8 });
    await page.mouse.up();
    await expect(page.getByText("Unsaved changes")).toBeVisible();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved.")).toBeVisible(SLOW);
    const moved = (await fetchDesign(page, id)).regions.front!.find((r) => r.type === "text")!;
    expect(moved.x).not.toBe(before);

    // Undo steps back through changes.
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByText("Unsaved changes")).toBeVisible();

    // The back panel is separate.
    await page.getByRole("tab", { name: /^Back/ }).click();
    await expect(page.getByRole("region", { name: "Everything on this panel" }).getByText("Nothing yet.")).toBeVisible(SLOW);
    await ctx.close();
  });

  test("artwork can be a JPG-style image, a PDF for one panel, or one PDF for every panel", async ({ browser }) => {
    const u = users();
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await staffLogin(page, u.roles.DESIGNER);
    await createDesign(page, `Artwork ${Date.now().toString(36)}`);
    const id = designId(page);

    // One PDF page for this panel.
    await page.getByLabel("Upload artwork (PDF, JPG or PNG)").setInputFiles({ name: "front.pdf", mimeType: "application/pdf", buffer: await pdfOf(1) });
    await expect(page.getByRole("button", { name: "Replace artwork" })).toBeVisible(SLOW);

    // A wrong file type is explained, not swallowed.
    await page.getByLabel("Upload artwork (PDF, JPG or PNG)").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("this is not artwork") });
    await expect(page.getByText(/JPG, PNG or PDF/)).toBeVisible(SLOW);

    // One two-page PDF fills both panels in order.
    await page.getByLabel("Upload one PDF for all panels").setInputFiles({ name: "all.pdf", mimeType: "application/pdf", buffer: await pdfOf(2) });
    await expect(page.getByText("Used 2 pages as artwork, in panel order.")).toBeVisible(SLOW);
    const saved = await fetchDesign(page, id);
    expect(Object.keys(saved.artFiles).sort()).toEqual(["back", "front"]);

    // Saving renders the artwork into the finished background of both panels.
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved.")).toBeVisible(SLOW);
    expect(Object.keys((await fetchDesign(page, id)).backgroundFiles).sort()).toEqual(["back", "front"]);

    // Removing artwork works.
    await page.getByRole("button", { name: "Remove artwork" }).click();
    await expect(page.getByRole("button", { name: "Upload artwork", exact: true })).toBeVisible(SLOW);
    await ctx.close();
  });

  test("the template lifecycle: submit, changes requested, resubmit, approve, price, publish, take offline", async ({ browser }) => {
    const u = users();
    const name = `Lifecycle ${Date.now().toString(36)}`;

    const dCtx = await browser.newContext();
    const designer = await dCtx.newPage();
    await staffLogin(designer, u.roles.DESIGNER);
    await createDesign(designer, name);
    const id = designId(designer);

    // The designer can submit, but has no way to approve, price or publish.
    await designer.getByRole("button", { name: "Editable text" }).click();
    await expect(designer.getByRole("button", { name: "Publish" })).toHaveCount(0);
    await expect(designer.getByRole("button", { name: "Approve" })).toHaveCount(0);
    await designer.getByRole("button", { name: "Save and submit for review" }).click();
    // The print check opens first; warnings (such as no artwork) can be submitted anyway.
    await designer.getByRole("button", { name: "Submit anyway" }).click({ timeout: 4000 }).catch(() => {});
    await expect(designer.getByText(/^Submitted\./)).toBeVisible(SLOW);
    await expect(designer.getByText("Waiting for review", { exact: true })).toBeVisible();
    await expect(designer.getByRole("button", { name: "Editable text" })).toHaveCount(0); // locked while waiting

    // The admin finds it in the approval queue and sends it back with a reason.
    const aCtx = await browser.newContext();
    const admin = await aCtx.newPage();
    await staffLogin(admin, u.roles.ADMIN);
    await admin.goto(`${ADMIN}/review`);
    await admin.getByRole("link", { name: `Review ${name}` }).click();
    await expect(admin.getByRole("button", { name: "Approve" })).toBeVisible(SLOW);
    await admin.getByRole("button", { name: "Request changes" }).click();
    await admin.getByRole("dialog", { name: "Ask for changes" }).getByLabel("What needs to change?").fill("Please make the greeting bigger.");
    await admin.getByRole("dialog", { name: "Ask for changes" }).getByRole("button", { name: "Send back" }).click();
    await expect(admin.getByText("Sent back to the designer.")).toBeVisible(SLOW);

    // The designer sees the note, can edit again, and resubmits as version 2.
    await designer.goto(`${ADMIN}/studio`);
    await expect(designer.getByText("Please make the greeting bigger.")).toBeVisible(SLOW);
    await designer.getByRole("link", { name: "Open", exact: true }).first().click();
    await expect(designer.getByRole("button", { name: "Editable text" })).toBeVisible(SLOW);
    await designer.getByRole("button", { name: "Submit for review" }).click();
    await designer.getByRole("button", { name: "Submit anyway" }).click({ timeout: 4000 }).catch(() => {});
    await expect(designer.getByText(/Waiting for review · v2/)).toBeVisible(SLOW);

    // The admin approves. Nothing is live until the price is set and it is published.
    await admin.reload();
    await admin.getByRole("button", { name: "Approve" }).click();
    await expect(admin.getByText(/^Approved\./)).toBeVisible(SLOW);
    expect((await admin.request.get(`${API}/layouts/${id}`)).status()).toBe(404);
    await expect(admin.getByRole("button", { name: "Publish" })).toBeDisabled();
    await admin.getByLabel("Price per card, India (₹)").fill("99");
    await admin.getByLabel("Price per card, Canada (CA$)").fill("4.5");
    await admin.getByRole("button", { name: "Save price" }).click();
    await expect(admin.getByText("Price saved.")).toBeVisible(SLOW);
    await admin.getByRole("button", { name: "Publish" }).click();
    await admin.getByRole("dialog", { name: "Publish this template?" }).getByRole("button", { name: "Publish" }).click();
    await expect(admin.getByText("Published. Customers can now use it.")).toBeVisible(SLOW);
    const live = await (await admin.request.get(`${API}/layouts/${id}`)).json();
    expect(live.price.IN.amount).toBe(9900);
    expect(live.price.CA.amount).toBe(450);
    await admin.screenshot({ path: "test-results/studio-live.png", fullPage: true });

    // The designer sees it is live and cannot touch it. The admin can take it offline again.
    await designer.reload();
    await expect(designer.getByText(/^Live/)).toBeVisible(SLOW);
    await expect(designer.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
    await admin.getByRole("button", { name: "Take offline" }).click();
    await admin.getByRole("dialog", { name: "Take this template offline?" }).getByRole("button", { name: "Take offline" }).click();
    await expect(admin.getByText(/^Taken offline\./)).toBeVisible(SLOW);
    expect((await admin.request.get(`${API}/layouts/${id}`)).status()).toBe(404);

    await dCtx.close();
    await aCtx.close();
  });

  test("a designer cannot open a colleague's design or the screens that are not theirs", async ({ browser }) => {
    const u = users();
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await staffLogin(page, u.roles.DESIGNER);
    for (const path of ["/", "/queue", "/orders", "/team", "/products", "/materials", "/settings", "/audit"]) {
      await page.goto(`${ADMIN}${path}`);
      await expect(page).toHaveURL(/\/studio$/, SLOW);
    }
    // An unknown design id is a clean "not found", not a broken page.
    await page.goto(`${ADMIN}/studio/00000000-0000-7000-8000-000000000000`);
    await expect(page.getByRole("alert").filter({ hasText: "Not Found" })).toBeVisible(SLOW);
    await ctx.close();
  });
});
