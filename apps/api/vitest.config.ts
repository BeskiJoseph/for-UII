import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { defineConfig } from "vitest/config";

/**
 * The repository currently tracks stale compiled `.js` files next to the TypeScript sources (apps/api/src/**).
 * Vite would load such a `./x.js` import literally and silently run OLD code, so tests prefer the `.ts` source
 * whenever a TypeScript file imports `./x.js` and `./x.ts` exists (the same rule tsc and tsx apply).
 */
const preferTypeScriptSource = {
  name: "prefer-ts-over-stale-js",
  enforce: "pre" as const,
  resolveId(source: string, importer?: string) {
    if (!importer || !source.startsWith(".") || !source.endsWith(".js")) return null;
    const cleanImporter = importer.split("?")[0]!;
    if (!/\.(ts|tsx|mts)$/.test(cleanImporter)) return null;
    const ts = resolve(dirname(cleanImporter), source.replace(/\.js$/, ".ts"));
    if (existsSync(ts)) {
      const resolved = ts.replace(/\\/g, "/");
      console.log(`[PREFER-TS] Match: ${source} in ${cleanImporter} -> ${resolved}`);
      return resolved;
    }
    console.log(`[PREFER-TS] Not found: ${ts} for ${source} in ${cleanImporter}`);
    return null;
  },
};

/**
 * API unit + DB-backed tests.
 *
 * - The Razorpay values below are obviously fake, test-only strings. No test ever contacts Razorpay: the gateway is
 *   replaced by a scripted fake (src/payments/testing/fake-gateway.ts).
 * - DB-backed specs run only when TEST_DATABASE_URL points at a disposable database whose name contains "test"
 *   (see src/payments/testing/harness.ts). Otherwise they are skipped, never run against another database.
 */
export default defineConfig({
  plugins: [preferTypeScriptSource],
  test: {
    include: ["src/**/*.spec.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
    env: {
      NODE_ENV: "test",
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgresql://unused:unused@127.0.0.1:1/unused_test_db",
      PAYMENT_PROVIDER: "razorpay",
      ALLOW_FAKE_PAYMENTS: "false",
      RAZORPAY_MODE: "test",
      RAZORPAY_KEY_ID: "rzp_test_aBcDeFgH12345678",
      RAZORPAY_KEY_SECRET: "unitTestKeySecret_9f8e7d6c5b4a",
      RAZORPAY_WEBHOOK_SECRET: "unitTestWebhookSecret_1a2b3c4d5e6f7a8b",
      PAYMENT_SWEEPER_INTERVAL_SECONDS: "0",
      ORDER_PENDING_TTL_MINUTES: "60",
    },
  },
});
