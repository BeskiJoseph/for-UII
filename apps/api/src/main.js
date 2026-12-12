import "reflect-metadata";
import { HttpException, HttpStatus } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter } from "@nestjs/platform-fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import { AppModule } from "./app.module.js";
import { allowedOrigins, config, isProd } from "./config.js";
async function bootstrap() {
    const adapter = new FastifyAdapter({
        bodyLimit: 8 * 1024 * 1024, // JSON bodies (designs); panel images use their own larger limit below
        // Behind a proxy/CDN you must set this to the exact proxy hops so req.ip cannot be spoofed.
        trustProxy: config.TRUST_PROXY === "true" ? true : config.TRUST_PROXY === "false" ? false : config.TRUST_PROXY,
    });
    const app = await NestFactory.create(AppModule, adapter, { logger: ["error", "warn", "log"] });
    const fastify = app.getHttpAdapter().getInstance();
    // Raw 300 dpi panel images (validated again with sharp in the controller).
    fastify.addContentTypeParser("image/png", { parseAs: "buffer", bodyLimit: 35 * 1024 * 1024 }, (_req, body, done) => done(null, body));
    await app.register(helmet, {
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
    await app.register(cookie, { secret: config.COOKIE_SIGNING_SECRET });
    await app.register(cors, {
        origin: allowedOrigins,
        credentials: true,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization", "Accept", "X-Requested-With"],
        exposedHeaders: ["Content-Disposition"],
    });
    await app.register(rateLimit, {
        // Relaxed outside production, like the login limiter, so local dev and automated test runs (many browsers
        // sharing one IP) are not throttled. Production keeps the strict limit.
        max: isProd ? 300 : 6000,
        timeWindow: "1 minute",
        // Throw a real HTTP 429. The default is a plain Error, which Nest reports to the client as a 500.
        errorResponseBuilder: () => new HttpException({ statusCode: 429, message: "Too many requests. Please slow down and try again shortly." }, HttpStatus.TOO_MANY_REQUESTS),
    });
    // Admin layout background uploads (image or PDF). Validated again (magic bytes, sharp/pdfjs) in the controller.
    await app.register(multipart, { limits: { fileSize: 25 * 1024 * 1024, files: 1 } });
    // Defense against HTTP Parameter Pollution (HPP): reject duplicate query parameter keys
    fastify.addHook("preValidation", async (req) => {
        if (req.query && typeof req.query === "object") {
            for (const [key, value] of Object.entries(req.query)) {
                if (Array.isArray(value)) {
                    throw new HttpException({ statusCode: 400, message: `Duplicate query parameter: "${key}".` }, HttpStatus.BAD_REQUEST);
                }
            }
        }
    });
    app.setGlobalPrefix("v1");
    app.enableShutdownHooks();
    await app.listen(config.PORT, "0.0.0.0");
    console.log(`Magical Mails API listening on :${config.PORT} (${config.NODE_ENV}, payments: ${config.PAYMENTS_MODE})`);
}
bootstrap().catch((e) => {
    console.error(e);
    process.exit(1);
});
//# sourceMappingURL=main.js.map