import { expect, test } from "@playwright/test";
import { ADMIN, SHOP, staffLogin, users } from "./helpers";

const SLOW = { timeout: 45_000 };

test.describe("admin configuration", () => {
  test.skip(({ isMobile }) => isMobile, "desktop only");
  test.setTimeout(240_000);

  test("the admin adds a material, offers it on a card type, and sets Premium production", async ({ browser }) => {
    const tag = Date.now().toString(36);
    const material = `E2E stock ${tag}`;
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await staffLogin(page, users().roles.ADMIN);

    // 1. A new material, with an extra price.
    await page.goto(`${ADMIN}/materials`);
    await expect(page.getByRole("heading", { name: "Materials" })).toBeVisible(SLOW);
    await page.getByLabel("Name", { exact: true }).fill(material);
    await page.getByLabel("Extra, India (₹)").fill("12.50");
    await page.getByRole("button", { name: "Add material" }).click();
    await expect(page.getByText("Material added.")).toBeVisible(SLOW);
    const row = page.getByRole("row", { name: new RegExp(material) });
    await expect(row).toContainText("12.50");
    await expect(row).toContainText("0 card types");

    // 2. A card type can use only materials from that list, chosen with checkboxes.
    await page.goto(`${ADMIN}/products/new`);
    await expect(page.getByRole("heading", { name: "Papers customers can choose" }).or(page.getByText("Papers customers can choose"))).toBeVisible(SLOW);
    await expect(page.getByLabel(material)).toBeVisible(SLOW);
    await expect(page.getByLabel("Papers (comma separated)")).toHaveCount(0);

    // 3. Premium production: off by default, then on with a fee and its own target.
    await page.goto(`${ADMIN}/settings`);
    await expect(page.getByRole("heading", { name: "Production settings" })).toBeVisible(SLOW);
    await page.getByLabel("Offer Premium production to customers").check();
    await page.getByLabel("Extra per card, India (₹)").fill("30");
    await page.getByLabel("Extra per card, Canada (CA$)").fill("1.5");
    await page.getByLabel("Target days to print").first().fill("6");
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByText(/^Saved\./)).toBeVisible(SLOW);

    const options = await (await page.request.get("http://localhost:4000/v1/production-options")).json();
    expect(options.general.days).toBe(6);
    expect(options.premium.fee.IN.amount).toBe(3000);

    // Put it back so other tests see the default.
    await page.getByLabel("Offer Premium production to customers").uncheck();
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByText(/^Saved\./)).toBeVisible(SLOW);

    // 4. The changes are on the audit history.
    await page.goto(`${ADMIN}/audit`);
    await expect(page.getByRole("heading", { name: "Audit history" })).toBeVisible(SLOW);
    await expect(page.getByRole("cell", { name: "material.create" }).first()).toBeVisible(SLOW);
    await expect(page.getByRole("cell", { name: "production_settings.update" }).first()).toBeVisible();

    // 5. Turn the material off, then remove it again.
    await page.goto(`${ADMIN}/materials`);
    await page.getByRole("row", { name: new RegExp(material) }).getByRole("button", { name: "Turn off" }).click();
    await expect(page.getByText("Turned off.")).toBeVisible(SLOW);
    await page.getByRole("row", { name: new RegExp(material) }).getByRole("button", { name: "Delete" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete material" }).click();
    await expect(page.getByRole("row", { name: new RegExp(material) })).toHaveCount(0, SLOW);
    await ctx.close();
  });

  test("the storefront no longer has a Templates page of its own", async ({ page }) => {
    await page.goto(`${SHOP}/templates`);
    await expect(page).toHaveURL(/\/cards$/);
    await expect(page.getByRole("heading", { level: 1, name: "Design your own" })).toBeVisible();
  });
});
