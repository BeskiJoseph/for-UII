var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { isProd } from "../config.js";
/**
 * Small in-memory sliding-window limiter for sensitive endpoints (login, signup, MFA).
 * Good for one API process in local development; swap for Redis when running several instances.
 */
let RateLimiter = class RateLimiter {
    hits = new Map();
    /** Throws 429 if `key` has been used more than `max` times within `windowMs`. */
    hit(key, baseMax, windowMs) {
        // Local development and automated tests create many accounts quickly, so limits are relaxed there only.
        const max = isProd ? baseMax : baseMax * 50;
        const now = Date.now();
        const recent = (this.hits.get(key) ?? []).filter((t) => now - t < windowMs);
        if (recent.length >= max) {
            this.hits.set(key, recent);
            const retry = Math.ceil((windowMs - (now - recent[0])) / 1000);
            throw new HttpException({ statusCode: 429, message: `Too many attempts. Try again in ${retry} seconds.` }, HttpStatus.TOO_MANY_REQUESTS);
        }
        recent.push(now);
        this.hits.set(key, recent);
        if (this.hits.size > 10_000) {
            for (const [k, v] of this.hits)
                if (v.every((t) => now - t >= windowMs))
                    this.hits.delete(k);
        }
    }
};
RateLimiter = __decorate([
    Injectable()
], RateLimiter);
export { RateLimiter };
//# sourceMappingURL=rate-limiter.service.js.map