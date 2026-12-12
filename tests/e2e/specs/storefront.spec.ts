import { expect, test } from "@playwright/test";
import { uniqueEmail } from "./helpers";

test("home page renders and links to cards", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Design a card");
  await page.getByRole("link", { name: "Start designing" }).click();
  await expect(page).toHaveURL(/\/cards$/);
  await expect(page.getByRole("heading", { name: "Classic Flat Card 5×7 in" })).toBeVisible();
});

test("price follows the selected country", async ({ page }) => {
  await page.goto("/cards/classic-flat-5x7");
  await page.getByLabel("Country").selectOption("CA");
  await expect(page.getByText(/\$5\.99/).first()).toBeVisible();
  await page.getByLabel("Country").selectOption("IN");
  await expect(page.getByText(/₹149/).first()).toBeVisible();
});

test("signed-out visitors are sent to sign in for protected pages", async ({ page }) => {
  await page.goto("/account/orders");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount%2Forders/);
  await page.goto("/cart");
  await expect(page.getByText("Sign in to see the cards you have added.")).toBeVisible();
});

test("sign-up validates the form and signs the customer in", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Your name").fill("Asha Rao");
  await page.getByLabel("Email").fill(uniqueEmail("weak"));
  await page.getByLabel("Password").fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Use at least 10 characters.").first()).toBeVisible();

  await page.getByLabel("Password").fill("A-much-longer-passphrase-9");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("heading", { name: /Hello, Asha/ })).toBeVisible();

  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
});

test("wrong password shows a clear error", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("nobody@e2e.local");
  await page.getByLabel("Password").fill("not-the-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Wrong email or password.")).toBeVisible();
});
