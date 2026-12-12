import "reflect-metadata";
import { HttpException, HttpStatus } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import { AppModule } from "./app.module.js";
import { allowedOrigins, config, isProd, parseTrustProxy } from "./config.js";
import { describePaymentConfig, getPaymentConfig } from "./payments/payment-config.js";

async function bootstrap() {
  // Refuse to start with missing, placeholder or inconsistent payment settings (see payments/payment-config.ts).
  const paymentConfig = getPaymentConfig();
  if (process.env.PAYMENTS_MODE) {
    console.warn("[payments] PAYMENTS_MODE is no longer used. Set PAYMENT_PROVIDER and RAZORPAY_MODE instead (see docs/payments-razorpay.md).");
  }
  console.log(`[payments] ${describePaymentConfig(paymentConfig)}`);

  const adapter = new FastifyAdapter({
    bodyLimit: 8 * 1024 * 1024, // JSON bodies (designs); panel images use their own larger limit below
    // Reverse proxy client IP trust: safely resolves trusted hops/loopback so req.ip cannot be spoofed.
    trustProxy: parseTrustProxy(config.TRUST_PROXY) as never,
  });
  // rawBody: keeps the exact bytes of every JSON request on req.rawBody. The Razorpay webhook signature is an HMAC of
  // those exact bytes, so the webhook must never be verified against re-serialised JSON.
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter, { logger: ["error", "warn", "log"], rawBody: true });

  const fastify = app.getHttpAdapter().getInstance();

  // Raw 300 dpi panel images (validated again with sharp in the controller).
  fastify.addContentTypeParser("image/png", { parseAs: "buffer", bodyLimit: 35 * 1024 * 1024 }, (_req, body, done) => done(null, body));

  await app.register(helmet as never, {
    contentSecurityPolicy: isProd
      ? {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            imgSrc: ["'self'", "data:", "blob:"],
            fontSrc: ["'self'"],
            objectSrc: ["'none'"],
            frameAncestors: ["'none'"],
            baseUri: ["'self'"],
            formAction: ["'self'"],
            upgradeInsecureRequests: [],
          },
        }
      : false,
    crossOriginResourcePolicy: { policy: "same-site" },
    crossOriginOpenerPolicy: { policy: "same-origin" },
    hsts: isProd
      ? {
          maxAge: 63072000, // 2 years — eligible for browser preload lists
          includeSubDomains: true,
          preload: true,
        }
      : false,
    noSniff: true,
    frameguard: { action: "deny" },
    // Suppress X-Powered-By (already off by default in Fastify, belt-and-suspenders)
    hidePoweredBy: true,
  });

  // Sign cookies with an HMAC secret so tampering is detectable at the HTTP layer
  // before any database lookup occurs.
  await app.register(cookie as never, { secret: config.COOKIE_SIGNING_SECRET });

  await app.register(cors as never, {
    origin: allowedOrigins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Accept", "X-Requested-With"],
    exposedHeaders: ["Content-Disposition"],
  });
  await app.register(rateLimit as never, {
    // Relaxed outside production, like the login limiter, so local dev and automated test runs (many browsers
    // sharing one IP) are not throttled. Production keeps the strict limit.
    max: isProd ? 300 : 6000,
    timeWindow: "1 minute",
    // Razorpay delivers webhooks from its own servers (often several at once). They are authenticated by HMAC, not
    // by IP, and must not be rejected by a per-IP request limit (a 429 would make Razorpay retry later).
    allowList: (req: { url?: string }) => (req.url ?? "").split("?")[0] === "/v1/webhooks/razorpay",
    // Throw a real HTTP 429. The default is a plain Error, which Nest reports to the client as a 500.
    errorResponseBuilder: () =>
      new HttpException({ statusCode: 429, message: "Too many requests. Please slow down and try again shortly." }, HttpStatus.TOO_MANY_REQUESTS),
  });
  // Admin layout background uploads (image or PDF). Validated again (magic bytes, sharp/pdfjs) in the controller.
  await app.register(multipart as never, { limits: { fileSize: 25 * 1024 * 1024, files: 1 } });

  // Defense against HTTP Parameter Pollution (HPP): reject duplicate query parameter keys
  fastify.addHook("preValidation", async (req) => {
    // Webhook payload limit: Razorpay webhook payloads are typically < 10KB. Bound to 256KB to protect memory.
    const path = (req.url ?? "").split("?")[0];
    if (path === "/v1/webhooks/razorpay") {
      const contentLength = Number(req.headers["content-length"] || 0);
      if (contentLength > 256 * 1024) {
        throw new HttpException({ statusCode: 413, message: "Payload too large." }, HttpStatus.PAYLOAD_TOO_LARGE);
      }
    }

    if (req.query && typeof req.query === "object") {
      for (const [key, value] of Object.entries(req.query as Record<string, unknown>)) {
        if (Array.isArray(value)) {
          throw new HttpException({ statusCode: 400, message: `Duplicate query parameter: "${key}".` }, HttpStatus.BAD_REQUEST);
        }
      }
    }
  });

  app.setGlobalPrefix("v1");
  app.enableShutdownHooks();

  await app.listen(config.PORT, "0.0.0.0");
  console.log(`Magical Mails API listening on :${config.PORT} (${config.NODE_ENV}, ${describePaymentConfig(paymentConfig)})`);
}

bootstrap().catch((e) => {
  console.error(e);
  process.exit(1);
});
