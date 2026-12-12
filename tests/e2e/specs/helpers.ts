import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { generate } from "otplib";

export const SHOP = process.env.E2E_BASE_URL ?? "http://localhost:3000";
export const ADMIN = process.env.E2E_ADMIN_URL ?? "http://localhost:3001";

type U = { email: string; password: string; secret: string };
export type StaffRoleKey =
  | "ADMIN" | "DESIGNER" | "PRODUCTION";
export type Fixture = { id: string; digits: string };
export const users = (): {
  admin: U;
  staff: U;
  printer2: U;
  roles: Record<StaffRoleKey, U>;
  jobs: { assign: Fixture; claim: Fixture; refund: Fixture; printerId: string; printerName: string };
  run: string;
} => JSON.parse(readFileSync(new URL("../.test-users.json", import.meta.url), "utf8"));

/** Signs in to the staff app, including the two-step code. */
export async function staffLogin(page: Page, u: U) {
  await page.goto(`${ADMIN}/login`);
  await page.getByLabel("Email").fill(u.email);
  await page.getByLabel("Password").fill(u.password);
  await page.getByRole("button", { name: "Continue" }).click();
  // Signing in is the first thing every test does, so under a full parallel run the dev server is still compiling.
  await expect(page.getByRole("heading", { name: "Enter your code" })).toBeVisible({ timeout: 45_000 });
  await page.getByLabel("6-digit code").fill(await generate({ secret: u.secret }));
  await page.getByRole("button", { name: "Verify" }).click();
  // The dev server compiles each route on first visit, which can take a while when several roles sign in at once.
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible({ timeout: 45_000 });
}

export const uniqueEmail = (tag: string) => `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e4)}@e2e.local`;
