import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";

// Automatically load local .env if present and process.env is not already populated
if (typeof process.loadEnvFile === "function") {
  for (const envPath of [resolve(process.cwd(), ".env"), resolve(process.cwd(), "apps/api/.env")]) {
    if (existsSync(envPath)) {
      try { process.loadEnvFile(envPath); } catch {}
      break;
    }
  }
}

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().default("postgresql://magicalmails:magicalmails_dev@localhost:5433/magicalmails"),

  /** Browser origins allowed to call the API with cookies. */
  STOREFRONT_ORIGIN: z.string().default("http://localhost:3000"),
  ADMIN_ORIGIN: z.string().default("http://localhost:3001"),

  /**
   * Parent domain the session cookies are scoped to, so the storefront and admin subdomains share
   * one cookie (e.g. ".magicalmails.com"). Leave empty for local development (host-only cookie).
   * When set, production cookies use SameSite=None so cross-subdomain requests carry them.
   */
  COOKIE_DOMAIN: z.string().default(""),

  /**
   * Cookie SameSite policy: "lax" (default for same-origin or reverse proxy),
   * "none" (required for cross-subdomain fetch), or "strict".
   */
  COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),

  S3_ENDPOINT: z.string().default("http://localhost:8000"),
  S3_REGION: z.string().default("us-east-1"),
  S3_BUCKET: z.string().default("magicalmails"),
  S3_ACCESS_KEY: z.string().default("magicalmails"),
  S3_SECRET_KEY: z.string().default("magicalmails_dev"),

  /**
   * Payment provider. "razorpay" (default) is the real gateway; with RAZORPAY_MODE=test it talks to Razorpay Test
   * Mode, with RAZORPAY_MODE=live to Live Mode. "fake" is the built-in simulated payment for isolated local/automated
   * tests only: it needs ALLOW_FAKE_PAYMENTS=true and is refused when NODE_ENV=production.
   * All payment settings are validated in payments/payment-config.ts when the API starts.
   */
  PAYMENT_PROVIDER: z.string().default("razorpay"),
  ALLOW_FAKE_PAYMENTS: z.string().default("false"),
  RAZORPAY_MODE: z.string().default(""),
  RAZORPAY_KEY_ID: z.string().default(""),
  RAZORPAY_KEY_SECRET: z.string().default(""),
  RAZORPAY_WEBHOOK_SECRET: z.string().default(""),
  RAZORPAY_API_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(15000),
  /** How long an unpaid order is held before the sweeper cancels it (after a final check with Razorpay). */
  ORDER_PENDING_TTL_MINUTES: z.coerce.number().int().min(15).max(1440).default(60),
  /** Seconds between sweeper runs (expired orders, lost webhooks, pending refunds). 0 disables the sweeper. */
  PAYMENT_SWEEPER_INTERVAL_SECONDS: z.coerce.number().int().min(0).max(3600).default(300),

  /** 32-byte key (base64) used to encrypt MFA secrets at rest. MUST be overridden in production. */
  DATA_ENCRYPTION_KEY: z.string().default("ZGV2LW9ubHkta2V5LWRvLW5vdC11c2UtaW4tcHJvZCEh"),

  /**
   * Secret used to HMAC-sign session cookies. Generates a `__Secure-` prefix cookie in production.
   * Generate: node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"
   * MUST be overridden in production.
   */
  COOKIE_SIGNING_SECRET: z.string().default("dev-cookie-secret-do-not-use-in-prod-at-all!!1234567890"),

  /** Seeded first admin. In production these MUST be overridden. */
  ADMIN_EMAIL: z.string().default("admin@magicalmails.local"),
  ADMIN_PASSWORD: z.string().default("ChangeMe-Admin-2026!"),

  /**
   * Number of trusted proxy hops (e.g. "1" behind a single load balancer, "2" behind CDN + LB).
   * In production this MUST be set correctly so req.ip cannot be spoofed via X-Forwarded-For.
   */
  TRUST_PROXY: z.string().default("false"),
});

export type Config = z.infer<typeof schema>;

export const config: Config = schema.parse(process.env);

if (config.NODE_ENV === "production") {
  // Payment settings (provider, Razorpay mode and keys, fake-payment ban) are validated in payments/payment-config.ts.
  if (
    config.DATA_ENCRYPTION_KEY.startsWith("ZGV2LW9ubHk") ||
    config.ADMIN_PASSWORD.startsWith("ChangeMe") ||
    config.ADMIN_EMAIL === "admin@magicalmails.local"
  ) {
    throw new Error("Default development secrets or administrator credentials are not allowed in production.");
  }

  if (config.COOKIE_SIGNING_SECRET.startsWith("dev-cookie-secret")) {
    throw new Error("COOKIE_SIGNING_SECRET must be overridden in production. Generate with: node -e \"console.log(require('crypto').randomBytes(48).toString('base64'))\"");
  }

  const keyBytes = Buffer.from(config.DATA_ENCRYPTION_KEY, "base64");
  if (keyBytes.length < 32) {
    throw new Error("DATA_ENCRYPTION_KEY must decode to at least 32 bytes (256 bits).");
  }

  if (Buffer.from(config.COOKIE_SIGNING_SECRET, "base64").length < 32) {
    throw new Error("COOKIE_SIGNING_SECRET must decode to at least 32 bytes.");
  }

  if (
    config.STOREFRONT_ORIGIN.includes("localhost") ||
    config.ADMIN_ORIGIN.includes("localhost")
  ) {
    throw new Error("Localhost origins are not allowed in production. Please set STOREFRONT_ORIGIN and ADMIN_ORIGIN to secure URLs.");
  }

  if (config.TRUST_PROXY === "false" || config.TRUST_PROXY === "0" || !config.TRUST_PROXY) {
    throw new Error(
      "TRUST_PROXY must be explicitly configured in production (e.g. '1', 'loopback', or proxy IP/CIDR) " +
        "so client IPs are not spoofed and rate limiting functions correctly behind reverse proxies.",
    );
  }

  if (config.COOKIE_DOMAIN && !config.COOKIE_DOMAIN.startsWith(".") && !config.COOKIE_DOMAIN.includes("localhost")) {
    throw new Error("COOKIE_DOMAIN, when configured, should start with a leading dot (e.g. '.magicalmails.com') for cross-subdomain sharing.");
  }
}

/**
 * Resolves TRUST_PROXY configuration to a type accepted by Fastify (boolean, string, or string[]).
 * When passed "1" or "loopback", it safely trusts local loopback reverse proxies (127.0.0.1, ::1).
 * Comma-separated strings are parsed into an array of trusted proxy IPs/CIDRs.
 */
export function parseTrustProxy(val: string): boolean | string | string[] {
  const v = val.trim().toLowerCase();
  if (v === "false" || !v) return false;
  if (v === "true") return true;
  if (v === "1" || v === "loopback") return ["127.0.0.1", "::1"];
  if (/^\d+$/.test(v)) return ["127.0.0.1", "::1"];
  const parts = val.split(",").map((s) => s.trim()).filter(Boolean);
  return parts.length === 1 ? parts[0]! : parts;
}

function expandOrigins(origins: string[]): string[] {
  const result = new Set<string>();
  for (const o of origins) {
    const clean = o.replace(/\/+$/, "");
    result.add(clean);
    try {
      const u = new URL(clean);
      if (u.hostname !== "localhost" && !u.hostname.startsWith("127.")) {
        if (u.hostname.startsWith("www.")) {
          u.hostname = u.hostname.replace(/^www\./, "");
          result.add(u.origin);
        } else if (!u.hostname.startsWith("admin.")) {
          u.hostname = `www.${u.hostname}`;
          result.add(u.origin);
        }
      }
    } catch {
      // ignore invalid URLs
    }
  }
  return [...result];
}

export const isProd = config.NODE_ENV === "production";
export const allowedOrigins = expandOrigins([
  config.STOREFRONT_ORIGIN,
  config.ADMIN_ORIGIN,
]);

