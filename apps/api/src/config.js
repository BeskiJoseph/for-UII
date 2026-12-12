import { z } from "zod";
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
    S3_ENDPOINT: z.string().default("http://localhost:8000"),
    S3_REGION: z.string().default("us-east-1"),
    S3_BUCKET: z.string().default("magicalmails"),
    S3_ACCESS_KEY: z.string().default("magicalmails"),
    S3_SECRET_KEY: z.string().default("magicalmails_dev"),
    /** "test" = built-in test payment (local development only). Real providers are enabled by their keys. */
    PAYMENTS_MODE: z.enum(["test", "live"]).default("test"),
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
export const config = schema.parse(process.env);
if (config.NODE_ENV === "production") {
    if (config.PAYMENTS_MODE === "test") {
        throw new Error("PAYMENTS_MODE=test is not allowed in production.");
    }
    if (config.DATA_ENCRYPTION_KEY.startsWith("ZGV2LW9ubHk") ||
        config.ADMIN_PASSWORD.startsWith("ChangeMe") ||
        config.ADMIN_EMAIL === "admin@magicalmails.local") {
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
    if (config.STOREFRONT_ORIGIN.includes("localhost") ||
        config.ADMIN_ORIGIN.includes("localhost")) {
        throw new Error("Localhost origins are not allowed in production. Please set STOREFRONT_ORIGIN and ADMIN_ORIGIN to secure URLs.");
    }
    if (config.TRUST_PROXY === "false" || config.TRUST_PROXY === "0") {
        // Emit a prominent warning — most production deployments sit behind a load balancer or CDN.
        // If wrong, req.ip returns the proxy's address and all IP-based rate limits are rendered useless.
        console.warn("[SECURITY WARNING] TRUST_PROXY is false in production. " +
            "If you are behind a reverse proxy or CDN, set TRUST_PROXY to the number of proxy hops (e.g. 1). " +
            "Without this, req.ip will be the proxy address and IP-based rate limiting will not work correctly.");
    }
}
export const isProd = config.NODE_ENV === "production";
export const allowedOrigins = [
    config.STOREFRONT_ORIGIN.replace(/\/+$/, ""),
    config.ADMIN_ORIGIN.replace(/\/+$/, ""),
];
//# sourceMappingURL=config.js.map