import { Body, Controller, Get, Headers, HttpCode, Inject, Post, Res } from "@nestjs/common";
import type { FastifyReply } from "fastify";
import "@fastify/cookie";
import { Auth, ClientIp, Ctx } from "../common/auth.decorator.js";
import { COOKIE_NAME, type Audience, type AuthContext } from "../common/auth.types.js";
import { config, isProd } from "../config.js";
import { AuthService, type LoginResult } from "./auth.service.js";

/**
 * Cookie attributes. When the API and the sites sit on different subdomains (api./admin./www.),
 * the cookie must be scoped to the shared parent domain and use SameSite=None so the browser
 * sends it on cross-subdomain requests. SameSite=None requires Secure, which production already is.
 * Locally everything is on localhost, so a host-only Lax cookie is correct.
 */
const cookieBase = () => {
  const sameSite = config.COOKIE_SAME_SITE ?? (config.COOKIE_DOMAIN ? "none" : "lax");
  const secure = sameSite === "none" ? true : isProd;
  return {
    httpOnly: true,
    sameSite,
    secure,
    path: "/",
    ...(config.COOKIE_DOMAIN ? { domain: config.COOKIE_DOMAIN } : {}),
  };
};

function setSessionCookie(res: FastifyReply, audience: Audience, r: LoginResult) {
  res.setCookie(COOKIE_NAME[audience], r.token, { ...cookieBase(), maxAge: Math.floor(r.maxAgeMs / 1000) });
}

function clearSessionCookie(res: FastifyReply, audience: Audience) {
  res.clearCookie(COOKIE_NAME[audience], cookieBase());
}

/** Customer accounts (the public shop). */
@Controller("auth")
export class ShopAuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Post("signup")
  async signup(
    @Body() body: unknown,
    @ClientIp() ip: string,
    @Headers("user-agent") ua: string | undefined,
    @Res({ passthrough: true }) res: FastifyReply,
  ) {
    const r = await this.auth.signup(body, ip, ua);
    setSessionCookie(res, "shop", r);
    return { ok: true };
  }

  @Post("login")
  @HttpCode(200)
  async login(
    @Body() body: unknown,
    @ClientIp() ip: string,
    @Headers("user-agent") ua: string | undefined,
    @Res({ passthrough: true }) res: FastifyReply,
  ) {
    const r = await this.auth.login("shop", body, ip, ua);
    setSessionCookie(res, "shop", r);
    return { ok: true };
  }

  @Post("logout")
  @HttpCode(200)
  @Auth({ audience: "shop" })
  async logout(@Ctx() ctx: AuthContext, @ClientIp() ip: string, @Res({ passthrough: true }) res: FastifyReply) {
    await this.auth.logout(ctx, ip);
    clearSessionCookie(res, "shop");
    return { ok: true };
  }

  @Post("logout-all")
  @HttpCode(200)
  @Auth({ audience: "shop" })
  async logoutAll(@Ctx() ctx: AuthContext, @ClientIp() ip: string, @Res({ passthrough: true }) res: FastifyReply) {
    await this.auth.logoutAll(ctx, ip);
    clearSessionCookie(res, "shop");
    return { ok: true };
  }

  @Get("me")
  @Auth({ audience: "shop" })
  me(@Ctx() ctx: AuthContext) {
    return this.auth.me(ctx);
  }

  @Post("profile")
  @HttpCode(200)
  @Auth({ audience: "shop" })
  async updateProfile(@Ctx() ctx: AuthContext, @Body() body: unknown, @ClientIp() ip: string) {
    return this.auth.updateProfile(ctx, body, ip);
  }

  @Get("sessions")
  @Auth({ audience: "shop" })
  sessions(@Ctx() ctx: AuthContext) {
    return this.auth.activeSessions(ctx);
  }

  @Post("change-password")
  @HttpCode(200)
  @Auth({ audience: "shop" })
  async changePassword(@Ctx() ctx: AuthContext, @Body() body: unknown, @ClientIp() ip: string) {
    await this.auth.changePassword(ctx, body, ip);
    return { ok: true };
  }
}

/** Staff and admin sign-in. Separate cookie, mandatory two-step verification. */
@Controller("staff/auth")
export class StaffAuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Post("login")
  @HttpCode(200)
  async login(
    @Body() body: unknown,
    @ClientIp() ip: string,
    @Headers("user-agent") ua: string | undefined,
    @Res({ passthrough: true }) res: FastifyReply,
  ) {
    const r = await this.auth.login("staff", body, ip, ua);
    setSessionCookie(res, "staff", r);
    return { next: r.next };
  }

  @Post("logout")
  @HttpCode(200)
  @Auth({ audience: "staff", preMfa: true, allowMustChange: true })
  async logout(@Ctx() ctx: AuthContext, @ClientIp() ip: string, @Res({ passthrough: true }) res: FastifyReply) {
    await this.auth.logout(ctx, ip);
    clearSessionCookie(res, "staff");
    return { ok: true };
  }

  @Post("logout-all")
  @HttpCode(200)
  @Auth({ audience: "staff", preMfa: true, allowMustChange: true })
  async logoutAll(@Ctx() ctx: AuthContext, @ClientIp() ip: string, @Res({ passthrough: true }) res: FastifyReply) {
    await this.auth.logoutAll(ctx, ip);
    clearSessionCookie(res, "staff");
    return { ok: true };
  }

  @Get("me")
  @Auth({ audience: "staff", preMfa: true, allowMustChange: true })
  me(@Ctx() ctx: AuthContext) {
    return this.auth.me(ctx);
  }

  @Get("sessions")
  @Auth({ audience: "staff", preMfa: true, allowMustChange: true })
  sessions(@Ctx() ctx: AuthContext) {
    return this.auth.activeSessions(ctx);
  }

  @Post("change-password")
  @HttpCode(200)
  @Auth({ audience: "staff", preMfa: true, allowMustChange: true })
  async changePassword(@Ctx() ctx: AuthContext, @Body() body: unknown, @ClientIp() ip: string) {
    await this.auth.changePassword(ctx, body, ip);
    return { ok: true };
  }

  @Post("mfa/setup")
  @HttpCode(200)
  @Auth({ audience: "staff", preMfa: true })
  mfaSetup(@Ctx() ctx: AuthContext) {
    return this.auth.mfaSetup(ctx);
  }

  @Post("mfa/enable")
  @HttpCode(200)
  @Auth({ audience: "staff", preMfa: true })
  async mfaEnable(@Ctx() ctx: AuthContext, @Body() body: unknown, @ClientIp() ip: string, @Res({ passthrough: true }) res: FastifyReply) {
    const rotated = await this.auth.mfaEnable(ctx, body, ip);
    // Re-set the cookie with the rotated token so the elevated session cannot be replayed
    // by anyone who captured the pre-MFA cookie.
    if (rotated.token) setSessionCookie(res, "staff", { token: rotated.token, maxAgeMs: rotated.maxAgeMs, next: "ok" });
    return { ok: true };
  }

  @Post("mfa/verify")
  @HttpCode(200)
  @Auth({ audience: "staff", preMfa: true })
  async mfaVerify(@Ctx() ctx: AuthContext, @Body() body: unknown, @ClientIp() ip: string, @Res({ passthrough: true }) res: FastifyReply) {
    const rotated = await this.auth.mfaVerify(ctx, body, ip);
    // Re-set the cookie with the rotated token so the elevated session cannot be replayed
    // by anyone who captured the pre-MFA cookie.
    if (rotated.token) setSessionCookie(res, "staff", { token: rotated.token, maxAgeMs: rotated.maxAgeMs, next: "ok" });
    return { ok: true };
  }
}
