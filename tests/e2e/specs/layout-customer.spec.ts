import { deflateSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import { ADMIN, staffLogin, uniqueEmail, users } from "./helpers";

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

test.describe("customers use a designer's published card", () => {
  test.skip(({ isMobile }) => isMobile, "desktop only");
  test.setTimeout(300_000);

  test("a customer fills in only the marked boxes, sees a proof, and orders it", async ({ browser }) => {
    const u = users();
    const name = `Customer card ${Date.now().toString(36)}`;

    /* ----- a designer's card goes live ----- */
    const sCtx = await browser.newContext();
    const staff = await sCtx.newPage();
    await staffLogin(staff, u.roles.ADMIN);
    await staff.goto(`${ADMIN}/studio`);
    await staff.getByRole("button", { name: "New design" }).click();
    const dlg = staff.getByRole("dialog", { name: "New design" });
    await dlg.getByLabel("Card").selectOption({ label: "Classic Flat Card 5×7 in" });
    await dlg.getByLabel("Design name").fill(name);
    await dlg.getByRole("button", { name: "Create and open" }).click();
    await expect(staff).toHaveURL(/\/studio\/[0-9a-f-]{36}$/, SLOW);
    const id = new URL(staff.url()).pathname.split("/").pop()!;
    await expect(staff.getByText("Loading the canvas…")).toHaveCount(0, SLOW);

    await staff.getByRole("button", { name: "Editable text" }).click();
    await staff.getByLabel("Name shown to the customer").fill("Greeting");
    await staff.getByLabel("Longest allowed (characters)").fill("30");
    await staff.getByRole("button", { name: "Photo area" }).click();
    await staff.getByLabel("Name shown to the customer").fill("Your photo");
    await staff.getByLabel("Upload artwork (PDF, JPG or PNG)").setInputFiles({ name: "art.png", mimeType: "image/png", buffer: solidPng(60, 80, [230, 200, 160]) });
    await expect(staff.getByRole("button", { name: "Replace artwork" })).toBeVisible(SLOW);
    await staff.getByRole("button", { name: "Save", exact: true }).click();
    await expect(staff.getByText("Saved.")).toBeVisible(SLOW);
    // Take it through the lifecycle (the studio UI for these steps is covered in studio.spec.ts).
    const step = async (path: string, method: "post" | "put", data: object) => {
      const res = await staff.request[method](`${API}/admin/layouts/${id}/${path}`, { headers: { origin: ADMIN }, data });
      expect(res.ok(), `${path}: ${await res.text()}`).toBe(true);
    };
    await step("submit", "post", {});
    await step("review", "post", { decision: "approve" });
    await step("price", "put", { IN: { amount: 9900 }, CA: { amount: 450 } });
    await step("publish", "post", {});

    try {
      /* ----- a customer finds it on the card's page ----- */
      const ctx = await browser.newContext({ baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000" });
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));

      await page.goto("/signup");
      await page.getByLabel("Your name").fill("Layout Customer");
      await page.getByLabel("Email").fill(uniqueEmail("layout"));
      await page.getByLabel("Password").fill("A-much-longer-passphrase-9");
      await page.getByRole("button", { name: "Create account" }).click();
      await expect(page).toHaveURL(/\/account$/);

      // The shop caches the catalogue for up to 20 seconds, so a design published a moment ago may take a short while.
      const link = page.getByRole("link", { name });
      await expect(async () => {
        await page.goto("/cards/classic-flat-5x7");
        await expect(link).toBeVisible({ timeout: 3_000 });
      }).toPass({ timeout: 60_000, intervals: [2_000] });
      await expect(page.getByRole("heading", { name: "Ready-made designs" })).toBeVisible();

      // The same card is also on the shop-wide page, reachable from the main menu, and filterable by size.
      await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Ready-made designs" }).click();
      await expect(page).toHaveURL(/\/designs$/);
      await expect(page.getByRole("heading", { level: 1, name: "Ready-made designs" })).toBeVisible();
      await expect(async () => {
        await page.goto("/designs");
        await expect(link).toBeVisible({ timeout: 3_000 });
      }).toPass({ timeout: 60_000, intervals: [2_000] });
      await page.goto("/designs?card=classic-flat-5x7");
      await expect(link).toBeVisible();
      // The old "Templates" address still lands somewhere sensible.
      await page.goto("/templates");
      await expect(page).toHaveURL(/\/cards$/);
      await expect(page.getByRole("heading", { level: 1, name: "Design your own" })).toBeVisible();

      await page.goto("/designs");
      await page.getByRole("link", { name }).click();
      await expect(page).toHaveURL(new RegExp(`/design/classic-flat-5x7\\?layout=${id}`));

      // The customer gets exactly the designer's two boxes, and no free-form tools.
      await expect(page.getByRole("heading", { name })).toBeVisible(SLOW);
      await expect(page.getByTestId("layout-preview")).toBeVisible(SLOW);
      await expect(page.getByRole("button", { name: "Text", exact: true })).toHaveCount(0);
      const greeting = page.getByLabel("Greeting");
      await expect(greeting).toBeVisible();
      await expect(greeting).toHaveAttribute("maxlength", "30");
      const before = await page.getByTestId("layout-preview").getAttribute("src");

      await greeting.fill("Happy Birthday Asha");
      await page.getByLabel("Choose a photo for Your photo").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: solidPng(400, 300, [40, 120, 200]) });
      await expect(page.getByLabel("Zoom")).toBeVisible(SLOW);
      // The live preview redraws with what the customer typed and added.
      await expect.poll(async () => page.getByTestId("layout-preview").getAttribute("src"), SLOW).not.toBe(before);
      await page.screenshot({ path: "test-results/layout-customer.png", fullPage: true });

      // Order it: the design is saved against the layout, with the customer's values only.
      await page.getByRole("button", { name: /Review & order/ }).click();
      const proof = page.getByRole("dialog");
      await expect(proof.getByRole("img", { name: "Front proof" })).toBeVisible(SLOW);
      await proof.getByRole("checkbox").check();
      const saving = page.waitForRequest((r) => r.url().endsWith("/v1/designs") && r.method() === "POST");
      await proof.getByRole("button", { name: "Add to cart" }).click();
      const body = (await saving).postDataJSON() as { layoutId: string; templateSlug?: string; document: Record<string, Record<string, { text?: string; photo?: unknown }>> };
      expect(body.layoutId).toBe(id);
      expect(body.templateSlug).toBeUndefined();
      const front = Object.values(body.document.front!);
      expect(front.some((v) => v.text === "Happy Birthday Asha")).toBe(true);
      expect(front.some((v) => !!v.photo)).toBe(true);
      await expect(proof.getByText("Added to your cart.")).toBeVisible({ timeout: 60_000 });

      // Both print files were accepted by the server (it checks they are 300 dpi PNGs of the right size).
      const mine = (await (await page.request.get(`${API}/designs`)).json()) as { hasProof: boolean; templateSlug: string | null }[];
      expect(mine[0]).toMatchObject({ hasProof: true, templateSlug: null });

      await proof.getByRole("link", { name: "View cart" }).click();
      await expect(page).toHaveURL(/\/cart$/);
      await expect(page.getByRole("heading", { name: "Classic Flat Card 5×7 in" })).toBeVisible();
      expect(errors).toEqual([]);
      await ctx.close();

      // A layout that is not live (or does not exist) is a clean 404, not an editor.
      const anon = await browser.newContext({ baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000" });
      const p2 = await anon.newPage();
      const res = await p2.goto("/design/classic-flat-5x7?layout=00000000-0000-7000-8000-000000000000");
      expect(res?.status()).toBe(404);
      await anon.close();
    } finally {
      // Take it offline again so other tests and the dev shop are not left with a stray live design.
      const origin = { origin: ADMIN };
      await staff.request.post(`${API}/admin/layouts/${id}/unpublish`, { headers: origin, data: {} }).catch(() => undefined);
      await sCtx.close();
    }
  });
});
