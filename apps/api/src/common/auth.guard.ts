import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AUTH_KEY } from "./auth.decorator.js";
import { COOKIE_NAME, type Audience, type AuthContext, type AuthOptions } from "./auth.types.js";
import { SessionService } from "./session.service.js";
import { allowedOrigins } from "../config.js";

const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function isOriginAllowed(originHeader?: string, refererHeader?: string): boolean {
  let sourceOrigin = originHeader;
  if (!sourceOrigin && refererHeader) {
    try {
      sourceOrigin = new URL(refererHeader).origin;
    } catch {
      return false;
    }
  }
  if (!sourceOrigin) return false;
  const cleanSource = sourceOrigin.replace(/\/+$/, "").toLowerCase();
  return allowedOrigins.some((allowed) => allowed.replace(/\/+$/, "").toLowerCase() === cleanSource);
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();

    // CSRF defence in depth (cookies are also SameSite=Lax): state-changing requests must come from our own sites.
    if (UNSAFE.has(req.method)) {
      const origin = req.headers.origin as string | undefined;
      const referer = req.headers.referer as string | undefined;
      const hasCookie = !!(req.cookies?.[COOKIE_NAME.shop] || req.cookies?.[COOKIE_NAME.staff]);

      // Modern browsers always send Sec-Fetch-Site. If it is "cross-site" or "none", reject the request
      // immediately — this is a more reliable signal than Origin/Referer for state-changing endpoints.
      const secFetchSite = req.headers["sec-fetch-site"] as string | undefined;
      if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "same-site") {
        throw new ForbiddenException("Request origin is not allowed.");
      }

      if (origin ? !isOriginAllowed(origin, referer) : (hasCookie && !isOriginAllowed(undefined, referer))) {
        throw new ForbiddenException("Request origin is not allowed.");
      }
    }

    const opts = this.reflector.getAllAndOverride<AuthOptions | undefined>(AUTH_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!opts) return true; // public route

    const audiences: Audience[] = opts.audience === "any" ? ["shop", "staff"] : [opts.audience];
    let auth: AuthContext | null = null;
    for (const a of audiences) {
      const token = req.cookies?.[COOKIE_NAME[a]] as string | undefined;
      if (!token) continue;
      auth = await this.sessions.resolve(token, a);
      if (auth) break;
    }
    if (!auth) throw new UnauthorizedException("Please sign in.");

    // ADMIN implicitly passes any staff route; otherwise the role must be listed.
    if (opts.roles && auth.user.role !== "ADMIN" && !opts.roles.includes(auth.user.role)) {
      throw new ForbiddenException("You do not have access to this.");
    }
    if (auth.user.mustChangePassword && !opts.allowMustChange) {
      throw new ForbiddenException("You must change your temporary password first.");
    }
    if (auth.audience === "staff" && !auth.mfaVerified && !opts.preMfa) {
      throw new UnauthorizedException("Two-step verification required.");
    }

    req.auth = auth;
    return true;
  }
}
