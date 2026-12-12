import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { isProd } from "../config.js";

/**
 * Small in-memory sliding-window limiter for sensitive endpoints (login, signup, MFA).
 * Good for one API process in local development; swap for Redis when running several instances.
 */
@Injectable()
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();

  /** Throws 429 if `key` has been used more than `max` times within `windowMs`. */
  hit(key: string, baseMax: number, windowMs: number) {
    // Local development and automated tests create many accounts quickly, so limits are relaxed there only.
    const max = isProd ? baseMax : baseMax * 50;
    const now = Date.now();
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      this.hits.set(key, recent);
      const retry = Math.ceil((windowMs - (now - recent[0]!)) / 1000);
      throw new HttpException(
        { statusCode: 429, message: `Too many attempts. Try again in ${retry} seconds.` },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 10_000) {
      for (const [k, v] of this.hits) if (v.every((t) => now - t >= windowMs)) this.hits.delete(k);
    }
  }
}
