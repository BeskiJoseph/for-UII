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
import { Body, Controller, Get, Headers, HttpCode, Inject, Post, Res } from "@nestjs/common";
import "@fastify/cookie";
import { Auth, ClientIp, Ctx } from "../common/auth.decorator.js";
import { COOKIE_NAME } from "../common/auth.types.js";
import { config, isProd } from "../config.js";
import { AuthService } from "./auth.service.js";
/**
 * Cookie attributes. When the API and the sites sit on different subdomains (api./admin./www.),
 * the cookie must be scoped to the shared parent domain and use SameSite=None so the browser
 * sends it on cross-subdomain requests. SameSite=None requires Secure, which production already is.
 * Locally everything is on localhost, so a host-only Lax cookie is correct.
 */
const cookieBase = () => config.COOKIE_DOMAIN
    ? { httpOnly: true, sameSite: "none", secure: true, path: "/", domain: config.COOKIE_DOMAIN }
    : { httpOnly: true, sameSite: "lax", secure: isProd, path: "/" };
function setSessionCookie(res, audience, r) {
    res.setCookie(COOKIE_NAME[audience], r.token, { ...cookieBase(), maxAge: Math.floor(r.maxAgeMs / 1000) });
}
function clearSessionCookie(res, audience) {
    res.clearCookie(COOKIE_NAME[audience], cookieBase());
}
/** Customer accounts (the public shop). */
let ShopAuthController = class ShopAuthController {
    auth;
    constructor(auth) {
        this.auth = auth;
    }
    async signup(body, ip, ua, res) {
        const r = await this.auth.signup(body, ip, ua);
        setSessionCookie(res, "shop", r);
        return { ok: true };
    }
    async login(body, ip, ua, res) {
        const r = await this.auth.login("shop", body, ip, ua);
        setSessionCookie(res, "shop", r);
        return { ok: true };
    }
    async logout(ctx, ip, res) {
        await this.auth.logout(ctx, ip);
        clearSessionCookie(res, "shop");
        return { ok: true };
    }
    async logoutAll(ctx, ip, res) {
        await this.auth.logoutAll(ctx, ip);
        clearSessionCookie(res, "shop");
        return { ok: true };
    }
    me(ctx) {
        return this.auth.me(ctx);
    }
    async updateProfile(ctx, body, ip) {
        return this.auth.updateProfile(ctx, body, ip);
    }
    sessions(ctx) {
        return this.auth.activeSessions(ctx);
    }
    async changePassword(ctx, body, ip) {
        await this.auth.changePassword(ctx, body, ip);
        return { ok: true };
    }
};
__decorate([
    Post("signup"),
    __param(0, Body()),
    __param(1, ClientIp()),
    __param(2, Headers("user-agent")),
    __param(3, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, Object]),
    __metadata("design:returntype", Promise)
], ShopAuthController.prototype, "signup", null);
__decorate([
    Post("login"),
    HttpCode(200),
    __param(0, Body()),
    __param(1, ClientIp()),
    __param(2, Headers("user-agent")),
    __param(3, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, Object]),
    __metadata("design:returntype", Promise)
], ShopAuthController.prototype, "login", null);
__decorate([
    Post("logout"),
    HttpCode(200),
    Auth({ audience: "shop" }),
    __param(0, Ctx()),
    __param(1, ClientIp()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], ShopAuthController.prototype, "logout", null);
__decorate([
    Post("logout-all"),
    HttpCode(200),
    Auth({ audience: "shop" }),
    __param(0, Ctx()),
    __param(1, ClientIp()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], ShopAuthController.prototype, "logoutAll", null);
__decorate([
    Get("me"),
    Auth({ audience: "shop" }),
    __param(0, Ctx()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ShopAuthController.prototype, "me", null);
__decorate([
    Post("profile"),
    HttpCode(200),
    Auth({ audience: "shop" }),
    __param(0, Ctx()),
    __param(1, Body()),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String]),
    __metadata("design:returntype", Promise)
], ShopAuthController.prototype, "updateProfile", null);
__decorate([
    Get("sessions"),
    Auth({ audience: "shop" }),
    __param(0, Ctx()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ShopAuthController.prototype, "sessions", null);
__decorate([
    Post("change-password"),
    HttpCode(200),
    Auth({ audience: "shop" }),
    __param(0, Ctx()),
    __param(1, Body()),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String]),
    __metadata("design:returntype", Promise)
], ShopAuthController.prototype, "changePassword", null);
ShopAuthController = __decorate([
    Controller("auth"),
    __param(0, Inject(AuthService)),
    __metadata("design:paramtypes", [AuthService])
], ShopAuthController);
export { ShopAuthController };
/** Staff and admin sign-in. Separate cookie, mandatory two-step verification. */
let StaffAuthController = class StaffAuthController {
    auth;
    constructor(auth) {
        this.auth = auth;
    }
    async login(body, ip, ua, res) {
        const r = await this.auth.login("staff", body, ip, ua);
        setSessionCookie(res, "staff", r);
        return { next: r.next };
    }
    async logout(ctx, ip, res) {
        await this.auth.logout(ctx, ip);
        clearSessionCookie(res, "staff");
        return { ok: true };
    }
    async logoutAll(ctx, ip, res) {
        await this.auth.logoutAll(ctx, ip);
        clearSessionCookie(res, "staff");
        return { ok: true };
    }
    me(ctx) {
        return this.auth.me(ctx);
    }
    sessions(ctx) {
        return this.auth.activeSessions(ctx);
    }
    async changePassword(ctx, body, ip) {
        await this.auth.changePassword(ctx, body, ip);
        return { ok: true };
    }
    mfaSetup(ctx) {
        return this.auth.mfaSetup(ctx);
    }
    async mfaEnable(ctx, body, ip, res) {
        const rotated = await this.auth.mfaEnable(ctx, body, ip);
        // Re-set the cookie with the rotated token so the elevated session cannot be replayed
        // by anyone who captured the pre-MFA cookie.
        if (rotated.token)
            setSessionCookie(res, "staff", { token: rotated.token, maxAgeMs: rotated.maxAgeMs, next: "ok" });
        return { ok: true };
    }
    async mfaVerify(ctx, body, ip, res) {
        const rotated = await this.auth.mfaVerify(ctx, body, ip);
        // Re-set the cookie with the rotated token so the elevated session cannot be replayed
        // by anyone who captured the pre-MFA cookie.
        if (rotated.token)
            setSessionCookie(res, "staff", { token: rotated.token, maxAgeMs: rotated.maxAgeMs, next: "ok" });
        return { ok: true };
    }
};
__decorate([
    Post("login"),
    HttpCode(200),
    __param(0, Body()),
    __param(1, ClientIp()),
    __param(2, Headers("user-agent")),
    __param(3, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, Object]),
    __metadata("design:returntype", Promise)
], StaffAuthController.prototype, "login", null);
__decorate([
    Post("logout"),
    HttpCode(200),
    Auth({ audience: "staff", preMfa: true, allowMustChange: true }),
    __param(0, Ctx()),
    __param(1, ClientIp()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], StaffAuthController.prototype, "logout", null);
__decorate([
    Post("logout-all"),
    HttpCode(200),
    Auth({ audience: "staff", preMfa: true, allowMustChange: true }),
    __param(0, Ctx()),
    __param(1, ClientIp()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], StaffAuthController.prototype, "logoutAll", null);
__decorate([
    Get("me"),
    Auth({ audience: "staff", preMfa: true, allowMustChange: true }),
    __param(0, Ctx()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], StaffAuthController.prototype, "me", null);
__decorate([
    Get("sessions"),
    Auth({ audience: "staff", preMfa: true, allowMustChange: true }),
    __param(0, Ctx()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], StaffAuthController.prototype, "sessions", null);
__decorate([
    Post("change-password"),
    HttpCode(200),
    Auth({ audience: "staff", preMfa: true, allowMustChange: true }),
    __param(0, Ctx()),
    __param(1, Body()),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String]),
    __metadata("design:returntype", Promise)
], StaffAuthController.prototype, "changePassword", null);
__decorate([
    Post("mfa/setup"),
    HttpCode(200),
    Auth({ audience: "staff", preMfa: true }),
    __param(0, Ctx()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], StaffAuthController.prototype, "mfaSetup", null);
__decorate([
    Post("mfa/enable"),
    HttpCode(200),
    Auth({ audience: "staff", preMfa: true }),
    __param(0, Ctx()),
    __param(1, Body()),
    __param(2, ClientIp()),
    __param(3, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String, Object]),
    __metadata("design:returntype", Promise)
], StaffAuthController.prototype, "mfaEnable", null);
__decorate([
    Post("mfa/verify"),
    HttpCode(200),
    Auth({ audience: "staff", preMfa: true }),
    __param(0, Ctx()),
    __param(1, Body()),
    __param(2, ClientIp()),
    __param(3, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String, Object]),
    __metadata("design:returntype", Promise)
], StaffAuthController.prototype, "mfaVerify", null);
StaffAuthController = __decorate([
    Controller("staff/auth"),
    __param(0, Inject(AuthService)),
    __metadata("design:paramtypes", [AuthService])
], StaffAuthController);
export { StaffAuthController };
//# sourceMappingURL=auth.controller.js.map