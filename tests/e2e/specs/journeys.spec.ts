import { expect, test } from "@playwright/test";
import { ADMIN, SHOP, staffLogin, uniqueEmail, users } from "./helpers";

test.describe("customer to printer to doorstep", () => {
  test.skip(({ isMobile }) => isMobile, "desktop only");

  test("a customer orders a card, staff print and ship it, the customer sees tracking", async ({ page, browser }, info) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    // 1. Customer signs up
    await page.goto("/signup");
    await page.getByLabel("Your name").fill("Journey Customer");
    await page.getByLabel("Email").fill(uniqueEmail("journey"));
    await page.getByLabel("Password").fill("A-much-longer-passphrase-9");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/account$/);

    // 2. Designs a card from a template
    await page.goto("/design/classic-flat-5x7?template=birthday-confetti");
    await expect(page.getByText("Loading studio…")).toBeHidden({ timeout: 25_000 });
    await page.getByRole("button", { name: "Text", exact: true }).click();
    await page.keyboard.type("See you at the party");
    await page.keyboard.press("Escape");
    await expect(page.getByText(/outside the safe area/)).toBeHidden();
    await page.screenshot({ path: `test-results/journey-editor.png` });

    // 3. Reviews the proof and adds to cart (uploads 300 dpi print files to the server)
    await page.getByRole("button", { name: /Review & order/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("img", { name: "Front proof" })).toBeVisible();
    await dialog.getByLabel("Quantity").fill("2");
    await expect(dialog.getByRole("button", { name: "Add to cart" })).toBeDisabled();
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Add to cart" }).click();
    await expect(dialog.getByText("Added to your cart.")).toBeVisible({ timeout: 30_000 });
    await dialog.getByRole("link", { name: "View cart" }).click();

    // 4. Cart shows the server preview and totals
    await expect(page).toHaveURL(/\/cart$/);
    await expect(page.getByRole("heading", { name: "Classic Flat Card 5×7 in" })).toBeVisible();
    await expect(page.getByText("Total", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Checkout" }).click();

    // 5. Checkout validates, then takes the SIMULATED payment. This journey requires the API to run with
    //    PAYMENT_PROVIDER=fake and ALLOW_FAKE_PAYMENTS=true (isolated testing). The real Razorpay Checkout window is
    //    third-party UI and is verified manually with Razorpay Test Mode (see docs/payments-razorpay.md).
    await page.getByRole("button", { name: "Continue to payment" }).click();
    await expect(page.getByText("Enter the recipient's full name.")).toBeVisible();
    await page.getByLabel("Full name").fill("Asha Rao");
    await page.getByLabel("Street address").fill("12 MG Road");
    await page.getByLabel("City").fill("Bengaluru");
    await page.getByLabel("State").selectOption("Karnataka");
    await page.getByLabel("PIN code").fill("560001");
    await page.getByRole("button", { name: "Continue to payment" }).click();
    await expect(page.getByText("Simulated payment (isolated testing only)")).toBeVisible();
    const heading = await page.getByRole("heading", { name: /Pay for order/ }).innerText();
    const orderNo = heading.match(/PG-\d+/)![0];
    await page.getByRole("button", { name: /\(simulated\)/ }).click();
    await expect(page).toHaveURL(/\/account\/orders\/.+placed=1/);
    await expect(page.getByText("Thank you! Your payment is confirmed and your order is in the print queue.")).toBeVisible();
    const orderUrl = page.url();

    // 6. Print staff pick it up in the staff app
    const staffCtx = await browser.newContext();
    const staff = await staffCtx.newPage();
    await staffLogin(staff, users().staff);
    await expect(staff).toHaveURL(/\/queue/);
    // Staff do not get admin pages
    await expect(staff.getByRole("link", { name: "Orders" })).toHaveCount(0);
    await expect(staff.getByRole("link", { name: "Team" })).toHaveCount(0);

    const row = staff.getByRole("row", { name: new RegExp(orderNo) });
    await expect(row).toBeVisible();
    await row.getByRole("link", { name: "Open" }).click();
    await expect(staff.getByRole("heading", { name: new RegExp(`${orderNo} · 2 ×`) })).toBeVisible();
    await expect(staff.getByRole("img", { name: "Front panel" })).toBeVisible();
    await expect(staff.getByRole("link", { name: "Open print file (PDF)" })).toHaveAttribute("href", /print\.pdf$/);

    // The print file really is a PDF (fetched with the staff session)
    const pdfHref = (await staff.getByRole("link", { name: "Open print file (PDF)" }).getAttribute("href"))!;
    const pdf = await staffCtx.request.get(pdfHref);
    expect(pdf.status()).toBe(200);
    expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");

    await staff.getByRole("button", { name: "Start printing" }).click();
    await expect(staff.getByText("You are now printing this job.")).toBeVisible();
    await staff.getByRole("button", { name: "Printed, check quality" }).click();
    await expect(staff.getByText("Printed. Now check the quality.")).toBeVisible();
    await staff.getByRole("button", { name: "Quality OK, packed" }).click();
    await expect(staff.getByText("Quality approved and packed.")).toBeVisible();
    await staff.getByRole("button", { name: "Mark shipped…" }).click();
    await staff.getByRole("button", { name: "Confirm shipped" }).click(); // browser validation blocks empty fields
    await staff.getByLabel("Carrier").fill("India Post");
    await staff.getByLabel("Tracking number").fill("EE123456789IN");
    await staff.getByRole("button", { name: "Confirm shipped" }).click();
    await expect(staff.getByText(/Marked as shipped/)).toBeVisible();
    await staff.screenshot({ path: `test-results/journey-staff-job.png`, fullPage: true });
    await staffCtx.close();

    // 7. The customer sees the order shipped, with tracking
    await page.goto(orderUrl.replace("?placed=1", ""));
    await expect(page.getByText("Shipped").first()).toBeVisible();
    await expect(page.getByText("India Post EE123456789IN")).toBeVisible();

    expect(errors).toEqual([]);
    void info;
  });
});

test.describe("staff app access control", () => {
  test.skip(({ isMobile }) => isMobile, "desktop only");

  test("print staff only get the queue; admins get everything", async ({ browser }) => {
    const u = users();
    const sCtx = await browser.newContext();
    const s = await sCtx.newPage();
    await staffLogin(s, u.staff);
    // Opening a screen outside their workspace sends them back to their own home: the print queue.
    await s.goto(`${ADMIN}/products`);
    await expect(s).toHaveURL(/\/queue/);
    await s.goto(`${ADMIN}/team`);
    await expect(s).toHaveURL(/\/queue/);
    await sCtx.close();

    const aCtx = await browser.newContext();
    const a = await aCtx.newPage();
    await staffLogin(a, u.admin);
    for (const name of ["Overview", "Print queue", "Orders", "Design studio", "Card types", "Materials", "Production settings", "Team", "Audit history"]) {
      await expect(a.getByRole("link", { name, exact: true })).toBeVisible();
    }
    await aCtx.close();
  });

  test("a customer account cannot sign in to the staff app", async ({ page, request }) => {
    const email = uniqueEmail("cust");
    const r = await request.post("http://localhost:4000/v1/auth/signup", {
      headers: { Origin: SHOP }, data: { name: "Just A Customer", email, password: "A-much-longer-passphrase-9" },
    });
    expect(r.ok()).toBe(true);
    await page.goto(`${ADMIN}/login`);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("A-much-longer-passphrase-9");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("Wrong email or password.")).toBeVisible();
  });

  test("admin adds a card type that appears in the shop", async ({ page, browser }) => {
    const tag = Date.now().toString(36);
    await staffLogin(page, users().admin);

    await page.goto(`${ADMIN}/products/new`);
    await page.getByLabel("Name").fill(`E2E Square Card ${tag}`);
    await page.getByLabel("Short description").fill("A square card made in a test.");
    await page.getByLabel("Flat width").fill("140");
    await page.getByLabel("Height", { exact: true }).fill("140");
    await page.getByLabel("India (₹)").fill("99");
    await page.getByLabel("Canada (CA$)").fill("4.5");
    // Papers come from the materials list; the sample material is always there.
    await page.getByLabel("300 gsm matte").check();
    await page.getByRole("button", { name: "Add card" }).click();
    await expect(page).toHaveURL(/\/products$/);
    await expect(page.getByText(`E2E Square Card ${tag}`)).toBeVisible();

    const shop = await browser.newPage();
    // The shop caches the catalogue for up to 20 seconds, so poll until the new card shows up.
    await expect(async () => {
      await shop.goto(`${SHOP}/cards`);
      await expect(shop.getByRole("heading", { name: `E2E Square Card ${tag}` })).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 50_000, intervals: [3_000] });
    await shop.close();
  });
});
