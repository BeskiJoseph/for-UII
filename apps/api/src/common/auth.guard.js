var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { ForbiddenException, Inject, Injectable, UnauthorizedException, } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AUTH_KEY } from "./auth.decorator.js";
import { COOKIE_NAME } from "./auth.types.js";
import { SessionService } from "./session.service.js";
import { allowedOrigins } from "../config.js";
const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);
function isOriginAllowed(originHeader, refererHeader) {
    let sourceOrigin = originHeader;
    if (!sourceOrigin && refererHeader) {
        try {
            sourceOrigin = new URL(refererHeader).origin;
        }
        catch {
            return false;
        }
    }
    if (!sourceOrigin)
        return false;
    const cleanSource = sourceOrigin.replace(/\/+$/, "").toLowerCase();
    return allowedOrigins.some((allowed) => allowed.replace(/\/+$/, "").toLowerCase() === cleanSource);
}
let AuthGuard = class AuthGuard {
    reflector;
    sessions;
    constructor(reflector, sessions) {
        this.reflector = reflector;
        this.sessions = sessions;
    }
    async canActivate(context) {
        const req = context.switchToHttp().getRequest();
        // CSRF defence in depth (cookies are also SameSite=Lax): state-changing requests must come from our own sites.
        if (UNSAFE.has(req.method)) {
            const origin = req.headers.origin;
            const referer = req.headers.referer;
            const hasCookie = !!(req.cookies?.[COOKIE_NAME.shop] || req.cookies?.[COOKIE_NAME.staff]);
            // Modern browsers always send Sec-Fetch-Site. If it is "cross-site" or "none", reject the request
            // immediately — this is a more reliable signal than Origin/Referer for state-changing endpoints.
            const secFetchSite = req.headers["sec-fetch-site"];
            if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "same-site") {
                throw new ForbiddenException("Request origin is not allowed.");
            }
            if (origin ? !isOriginAllowed(origin, referer) : (hasCookie && !isOriginAllowed(undefined, referer))) {
                throw new ForbiddenException("Request origin is not allowed.");
            }
        }
        const opts = this.reflector.getAllAndOverride(AUTH_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (!opts)
            return true; // public route
        const audiences = opts.audience === "any" ? ["shop", "staff"] : [opts.audience];
        let auth = null;
        for (const a of audiences) {
            const token = req.cookies?.[COOKIE_NAME[a]];
            if (!token)
                continue;
            auth = await this.sessions.resolve(token, a);
            if (auth)
                break;
        }
        if (!auth)
            throw new UnauthorizedException("Please sign in.");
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
};
AuthGuard = __decorate([
    Injectable(),
    __param(0, Inject(Reflector)),
    __param(1, Inject(SessionService)),
    __metadata("design:paramtypes", [Reflector,
        SessionService])
], AuthGuard);
export { AuthGuard };
//# sourceMappingURL=auth.guard.js.map