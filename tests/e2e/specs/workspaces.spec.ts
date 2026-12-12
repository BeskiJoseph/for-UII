import { expect, test } from "@playwright/test";
import { ADMIN, staffLogin, users, type StaffRoleKey } from "./helpers";

/**
 * Each role gets its own workspace: its own home, its own sidebar, and nothing else.
 * `nav` is the exact set of sidebar links; `home` is where sign-in lands.
 */
const WORKSPACES: { role: StaffRoleKey; home: RegExp; nav: string[]; blocked: string[] }[] = [
  {
    role: "ADMIN",
    home: /localhost:3001\/$/,
    nav: ["Overview", "Print queue", "Orders", "Template approval", "Design studio", "Card types", "Materials", "Production settings", "Team", "Audit history"],
    blocked: [],
  },
  { role: "DESIGNER", home: /\/studio$/, nav: ["Design studio"], blocked: ["/", "/queue", "/orders", "/team", "/products", "/materials", "/settings", "/audit"] },
  { role: "PRODUCTION", home: /\/queue$/, nav: ["Print queue"], blocked: ["/", "/orders", "/team", "/products", "/studio", "/materials", "/settings", "/audit"] },
];
// First visits to a screen are compiled on demand by the dev server, so navigation needs generous time.
const NAV_TIMEOUT = 45_000;

test.describe("every role sees only its own workspace", () => {
  test.skip(({ isMobile }) => isMobile, "desktop only");
  test.setTimeout(240_000);

  for (const w of WORKSPACES) {
    test(`${w.role}: lands on its home, sees exactly its screens`, async ({ browser }) => {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      await staffLogin(page, users().roles[w.role]);
      await expect(page).toHaveURL(w.home, { timeout: NAV_TIMEOUT });

      const links = page.getByRole("navigation", { name: "Main" }).getByRole("link");
      await expect(links).toHaveText(w.nav, { useInnerText: true });

      // Typing a URL for a screen outside the workspace sends them back home rather than showing it.
      for (const path of w.blocked) {
        await page.goto(`${ADMIN}${path}`);
        await expect(page).toHaveURL(w.home, { timeout: NAV_TIMEOUT });
      }
      await ctx.close();
    });
  }
});

test.describe("printing workspace", () => {
  test.skip(({ isMobile }) => isMobile, "desktop only");

  test("a printer claims an unassigned job and it moves to My jobs", async ({ browser }) => {
    const u = users();
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await staffLogin(page, u.printer2);

    // With no jobs of their own yet, the printer starts on Unassigned so new work is in front of them.
    await expect(page.getByRole("button", { name: /^Unassigned/ })).toHaveAttribute("aria-pressed", "true");
    const row = page.getByRole("row", { name: new RegExp(`PG-${u.jobs.claim.digits}`) });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Claim" }).click();
    await expect(row).toHaveCount(0); // gone from Unassigned

    await page.getByRole("button", { name: /^My jobs/ }).click();
    const mine = page.getByRole("row", { name: new RegExp(`PG-${u.jobs.claim.digits}`) });
    await expect(mine).toBeVisible();
    await expect(mine.getByText("You")).toBeVisible();
    await ctx.close();
  });

  test("the admin assigns a job to a printer from a clear Assign panel", async ({ browser }) => {
    const u = users();
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await staffLogin(page, u.roles.ADMIN);
    await page.getByRole("link", { name: "Print queue" }).click();

    await page.getByRole("row", { name: new RegExp(`PG-${u.jobs.assign.digits}`) }).getByRole("link", { name: "Open" }).click();
    const assign = page.getByRole("button", { name: "Assign", exact: true });
    await expect(assign).toBeDisabled(); // nothing changes until you choose someone

    // Only printing staff are offered, each with their open-job count.
    const options = page.getByLabel("Assign to").locator("option");
    await expect(options.filter({ hasText: /billing|support|admin/i })).toHaveCount(0);
    await expect(options.filter({ hasText: u.jobs.printerName })).toHaveCount(1);

    await page.getByLabel("Assign to").selectOption(u.jobs.printerId);
    await expect(assign).toBeEnabled();
    await assign.click();
    await expect(page.getByText(`Assigned to ${u.jobs.printerName}.`)).toBeVisible();
    await page.screenshot({ path: "test-results/ops-assign-panel.png", fullPage: true });
    await ctx.close();
  });

  test("cancelling a job asks first in a dialog, not a browser popup", async ({ browser }) => {
    const u = users();
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await staffLogin(page, u.roles.ADMIN);
    await page.goto(`${ADMIN}/queue/${u.jobs.assign.id}`);
    await page.getByRole("button", { name: "Cancel job" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Cancel this print job?" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Keep job" }).click();
    await expect(dialog).toBeHidden();
    await ctx.close();
  });
});
