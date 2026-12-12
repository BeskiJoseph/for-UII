import { config } from "../config.js";

/**
 * Payment configuration: one place that decides which provider is active and refuses unsafe or inconsistent
 * settings. The Razorpay code path is identical in Test and Live mode; only these values change.
 *
 *   PAYMENT_PROVIDER=razorpay  (default)  RAZORPAY_MODE=test|live  + keys + webhook secret
 *   PAYMENT_PROVIDER=fake                 isolated local/automated tests only (ALLOW_FAKE_PAYMENTS=true, never production)
 */

export type PaymentConfig =
  | { provider: "fake" }
  | {
      provider: "razorpay";
      mode: "test" | "live";
      /** true only for Live Mode keys. Stored on every Payment row so test and real money are never confused. */
      livemode: boolean;
      keyId: string;
      keySecret: string;
      webhookSecret: string;
      apiTimeoutMs: number;
    };

export type PaymentEnv = {
  NODE_ENV: string;
  PAYMENT_PROVIDER: string;
  ALLOW_FAKE_PAYMENTS: string;
  RAZORPAY_MODE: string;
  RAZORPAY_KEY_ID: string;
  RAZORPAY_KEY_SECRET: string;
  RAZORPAY_WEBHOOK_SECRET: string;
  RAZORPAY_API_TIMEOUT_MS?: number;
};

/** Thrown at startup. Messages name variables, never values. */
export class PaymentConfigError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Invalid payment configuration:\n - ${problems.join("\n - ")}`);
    this.name = "PaymentConfigError";
  }
}

const KEY_ID = /^rzp_(test|live)_[A-Za-z0-9]{8,}$/;
const PLACEHOLDER = /^(x+|\*+)$|replace|your[_-]|changeme|placeholder|example|<.*>/i;

function looksLikePlaceholder(value: string): boolean {
  const tail = value.replace(/^rzp_(test|live)_/, "");
  return PLACEHOLDER.test(value) || PLACEHOLDER.test(tail);
}

export function resolvePaymentConfig(env: PaymentEnv): PaymentConfig {
  const problems: string[] = [];
  const provider = env.PAYMENT_PROVIDER.trim().toLowerCase();
  const isProduction = env.NODE_ENV === "production";
  const fakeAllowed = env.ALLOW_FAKE_PAYMENTS.trim().toLowerCase() === "true";
  const mode = env.RAZORPAY_MODE.trim().toLowerCase();
  const keyId = env.RAZORPAY_KEY_ID.trim();
  const keySecret = env.RAZORPAY_KEY_SECRET.trim();
  const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET.trim();

  if (provider !== "razorpay" && provider !== "fake") {
    throw new PaymentConfigError([`PAYMENT_PROVIDER must be "razorpay" or "fake" (got "${provider || "empty"}").`]);
  }

  if (provider === "fake") {
    if (isProduction) problems.push('PAYMENT_PROVIDER=fake is not allowed when NODE_ENV=production.');
    if (!fakeAllowed) problems.push("PAYMENT_PROVIDER=fake also requires ALLOW_FAKE_PAYMENTS=true (explicit opt-in for local/automated tests).");
    if (mode === "live") problems.push("RAZORPAY_MODE=live cannot be combined with PAYMENT_PROVIDER=fake.");
    if (keyId.startsWith("rzp_live_")) problems.push("A Razorpay LIVE key id is configured while PAYMENT_PROVIDER=fake. Remove the live key from this environment.");
    if (problems.length) throw new PaymentConfigError(problems);
    return { provider: "fake" };
  }

  // --- Razorpay ---
  if (isProduction && fakeAllowed) problems.push("ALLOW_FAKE_PAYMENTS=true must not be set when NODE_ENV=production.");

  if (mode !== "test" && mode !== "live") {
    problems.push('RAZORPAY_MODE is required and must be "test" or "live".');
  }

  if (!keyId) problems.push("RAZORPAY_KEY_ID is required.");
  else if (looksLikePlaceholder(keyId)) problems.push("RAZORPAY_KEY_ID still contains a placeholder value.");
  else if (!KEY_ID.test(keyId)) problems.push('RAZORPAY_KEY_ID must look like "rzp_test_..." or "rzp_live_...".');

  if (!keySecret) problems.push("RAZORPAY_KEY_SECRET is required.");
  else if (looksLikePlaceholder(keySecret)) problems.push("RAZORPAY_KEY_SECRET still contains a placeholder value.");
  else if (keySecret.length < 16) problems.push("RAZORPAY_KEY_SECRET looks too short to be a real Razorpay key secret.");

  if (!webhookSecret) problems.push("RAZORPAY_WEBHOOK_SECRET is required (the secret you set on the Razorpay webhook; it is different from the key secret).");
  else if (looksLikePlaceholder(webhookSecret)) problems.push("RAZORPAY_WEBHOOK_SECRET still contains a placeholder value.");
  else if (webhookSecret.length < 16) problems.push("RAZORPAY_WEBHOOK_SECRET must be at least 16 characters (use 32+ random characters).");
  else if (webhookSecret === keySecret) problems.push("RAZORPAY_WEBHOOK_SECRET must be different from RAZORPAY_KEY_SECRET.");

  // Mode and key must agree: a live key can never run as "test" and vice versa.
  const keyMode = KEY_ID.exec(keyId)?.[1];
  if ((mode === "test" || mode === "live") && keyMode && keyMode !== mode) {
    problems.push(`RAZORPAY_MODE=${mode} does not match the key id (a ${keyMode} key). Use ${mode} keys with RAZORPAY_MODE=${mode}.`);
  }

  // Live money only from a production-configured process, so a developer machine cannot charge real cards by accident.
  if (mode === "live" && !isProduction) problems.push("RAZORPAY_MODE=live requires NODE_ENV=production.");

  if (problems.length) throw new PaymentConfigError(problems);

  return {
    provider: "razorpay",
    mode: mode as "test" | "live",
    livemode: mode === "live",
    keyId,
    keySecret,
    webhookSecret,
    apiTimeoutMs: env.RAZORPAY_API_TIMEOUT_MS ?? 15000,
  };
}

/** One-line description for startup logs. Contains no secrets (the key id is public; only its tail is shown). */
export function describePaymentConfig(c: PaymentConfig): string {
  if (c.provider === "fake") return "payments: FAKE provider (local/automated tests only, no real money)";
  const label = c.mode === "live" ? "LIVE MODE (real money)" : "TEST MODE (no real money)";
  return `payments: razorpay ${label}, key ${c.keyId.slice(0, 9)}...${c.keyId.slice(-4)}`;
}

let cached: PaymentConfig | undefined;

/** The validated payment configuration of this process. Throws PaymentConfigError when settings are unsafe. */
export function getPaymentConfig(): PaymentConfig {
  cached ??= resolvePaymentConfig({
    NODE_ENV: config.NODE_ENV,
    PAYMENT_PROVIDER: config.PAYMENT_PROVIDER,
    ALLOW_FAKE_PAYMENTS: config.ALLOW_FAKE_PAYMENTS,
    RAZORPAY_MODE: config.RAZORPAY_MODE,
    RAZORPAY_KEY_ID: config.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: config.RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: config.RAZORPAY_WEBHOOK_SECRET,
    RAZORPAY_API_TIMEOUT_MS: config.RAZORPAY_API_TIMEOUT_MS,
  });
  return cached;
}

/** Test helper: forget the memoized config. */
export function resetPaymentConfigForTests() {
  cached = undefined;
}
