import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { generateSecret, generateURI, verify as verifyTotp } from "otplib";
import QRCode from "qrcode";
import { z } from "zod";
import { isStaffRole } from "@magicalmails/configuration";
import type { Audience, AuthContext } from "../common/auth.types.js";
import { AuditService } from "../common/audit.service.js";
import { RateLimiter } from "../common/rate-limiter.service.js";
import { SessionService } from "../common/session.service.js";
import { decrypt, encrypt } from "../common/crypto.js";
import { parse } from "../common/zod.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { DUMMY_HASH, hashPassword, passwordProblem, verifyPassword } from "./password.js";

const email = z.string().trim().toLowerCase().email("Enter a valid email address.").max(254);

export const signupSchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(100),
  email,
  password: z.string().min(1, "Enter a password.").max(128),
});
export const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password.").max(128) });
export const codeSchema = z.object({ code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code.") });
export const changePasswordSchema = z.object({
  current: z.string().min(1).max(128),
  next: z.string().min(1).max(128),
});
export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(100),
});

const LOCK_AFTER = 5;
const LOCK_MS = 15 * 60 * 1000;
const ISSUER = "Magical Mails";

export type LoginResult = {
  token: string;
  maxAgeMs: number;
  next: "ok" | "change_password" | "mfa_setup" | "mfa_verify";
};

@Injectable()
export class AuthService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(RateLimiter) private readonly limiter: RateLimiter,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async signup(body: unknown, ip: string, ua?: string): Promise<LoginResult> {
    const dto = parse(signupSchema, body);
    this.limiter.hit(`signup:${ip}`, 10, 60 * 60 * 1000);
    // Customer signups always use the CUSTOMER role; role is passed for consistent API.
    const problem = passwordProblem(dto.password, dto.email, "CUSTOMER");
    if (problem) throw new BadRequestException({ statusCode: 400, message: problem, fields: { password: problem } });

    const exists = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (exists) {
      throw new ConflictException({
        statusCode: 409,
        message: "An account with this email already exists. Try signing in.",
        fields: { email: "This email is already registered." },
      });
    }
    const user = await this.prisma.user.create({
      data: { email: dto.email, name: dto.name, passwordHash: await hashPassword(dto.password, "CUSTOMER"), role: "CUSTOMER" },
    });
    await this.audit.log({ user: { ...user, mfaEnabled: false } } as never, "user.signup", "User", user.id, undefined, ip);
    const s = await this.sessions.create(user.id, "shop", true, ip, ua);
    return { ...s, next: "ok" };
  }

  async login(audience: Audience, body: unknown, ip: string, ua?: string): Promise<LoginResult> {
    const dto = parse(loginSchema, body);
    this.limiter.hit(`login-ip:${ip}`, 30, 10 * 60 * 1000);
    this.limiter.hit(`login-email:${audience}:${dto.email}`, 10, 10 * 60 * 1000);

    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    const generic = new UnauthorizedException("Wrong email or password.");
    if (!user) {
      await verifyPassword(DUMMY_HASH, dto.password); // keep timing similar
      throw generic;
    }
    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new HttpException(
        { statusCode: 429, message: "Too many failed attempts. Please try again in a few minutes." },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const ok = await verifyPassword(user.passwordHash, dto.password);
    if (!ok) {
      const failed = user.failedLogins + 1;
      await this.prisma.user.update({
        where: { id: user.id },
        data: failed >= LOCK_AFTER
          ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) }
          : { failedLogins: failed },
      });
      await this.audit.log(null, "auth.login_failed", "User", user.id, { audience }, ip);
      throw generic;
    }
    const roleOk = audience === "shop" ? user.role === "CUSTOMER" : isStaffRole(user.role);
    if (!roleOk || !user.active) throw generic;

    await this.prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
    const s = await this.sessions.create(user.id, audience, audience === "shop", ip, ua);
    await this.audit.log({ user: user as never }, "auth.login", "User", user.id, { audience }, ip);

    let next: LoginResult["next"] = "ok";
    if (audience === "staff") {
      next = user.mustChangePassword ? "change_password" : user.mfaEnabled ? "mfa_verify" : "mfa_setup";
    }
    return { ...s, next };
  }

  async logout(ctx: AuthContext, ip: string) {
    await this.sessions.destroy(ctx.sessionId);
    await this.audit.log(ctx, "auth.logout", "User", ctx.user.id, undefined, ip);
  }

  async logoutAll(ctx: AuthContext, ip: string) {
    await this.sessions.destroyAllForUser(ctx.user.id);
    await this.audit.log(ctx, "auth.logout_all", "User", ctx.user.id, undefined, ip);
  }

  async updateProfile(ctx: AuthContext, body: unknown, ip: string) {
    const dto = parse(updateProfileSchema, body);
    const updated = await this.prisma.user.update({
      where: { id: ctx.user.id },
      data: { name: dto.name },
      select: { id: true, name: true, email: true, role: true },
    });
    await this.audit.log(ctx, "auth.profile_updated", "User", ctx.user.id, { name: dto.name }, ip);
    return updated;
  }

  async activeSessions(ctx: AuthContext) {
    const rows = await this.sessions.listForUser(ctx.user.id);
    return rows.map((s) => ({
      id: s.id,
      audience: s.audience,
      mfaVerified: s.mfaVerified,
      ip: s.ip,
      userAgent: s.userAgent,
      lastSeenAt: s.lastSeenAt,
      createdAt: s.createdAt,
      current: s.id === ctx.sessionId,
    }));
  }

  async changePassword(ctx: AuthContext, body: unknown, ip: string) {
    const dto = parse(changePasswordSchema, body);
    this.limiter.hit(`pwchange:${ctx.user.id}`, 6, 10 * 60 * 1000);
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: ctx.user.id } });
    if (!(await verifyPassword(user.passwordHash, dto.current))) {
      throw new BadRequestException({ statusCode: 400, message: "Your current password is wrong.", fields: { current: "Wrong password." } });
    }
    const problem = passwordProblem(dto.next, user.email, user.role);
    if (problem) throw new BadRequestException({ statusCode: 400, message: problem, fields: { next: problem } });
    if (dto.next === dto.current) {
      throw new BadRequestException({ statusCode: 400, message: "Choose a new password.", fields: { next: "Choose a new password." } });
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(dto.next, user.role), mustChangePassword: false },
    });
    await this.sessions.destroyAllForUser(user.id, ctx.sessionId);
    await this.audit.log(ctx, "auth.password_changed", "User", user.id, undefined, ip);
  }

  /* ---------- MFA (staff and admin) ---------- */

  async mfaSetup(ctx: AuthContext) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: ctx.user.id } });
    if (user.mfaEnabled) throw new BadRequestException("Two-step verification is already set up.");
    const secret = generateSecret();
    await this.prisma.user.update({ where: { id: user.id }, data: { mfaSecret: encrypt(secret) } });
    const uri = generateURI({ issuer: ISSUER, label: user.email, secret });
    return { secret, otpauthUri: uri, qrDataUrl: await QRCode.toDataURL(uri, { margin: 1, width: 220 }) };
  }

  async mfaEnable(ctx: AuthContext, body: unknown, ip: string) {
    const { code } = parse(codeSchema, body);
    this.limiter.hit(`mfa:${ctx.user.id}`, 8, 5 * 60 * 1000);
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: ctx.user.id } });
    if (user.mfaEnabled || !user.mfaSecret) throw new BadRequestException("Start the setup first.");
    if (!(await this.checkCode(user.mfaSecret, code))) {
      throw new BadRequestException({ statusCode: 400, message: "That code is not correct.", fields: { code: "That code is not correct." } });
    }
    await this.prisma.user.update({ where: { id: user.id }, data: { mfaEnabled: true } });
    // Rotate the session token to prevent session-fixation on the now-elevated MFA session.
    const rotated = await this.sessions.markMfaVerified(ctx.sessionId);
    await this.audit.log(ctx, "auth.mfa_enabled", "User", user.id, undefined, ip);
    return rotated ?? { token: null, maxAgeMs: 0 };
  }

  async mfaVerify(ctx: AuthContext, body: unknown, ip: string) {
    const { code } = parse(codeSchema, body);
    this.limiter.hit(`mfa:${ctx.user.id}`, 8, 5 * 60 * 1000);
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: ctx.user.id } });
    if (!user.mfaEnabled || !user.mfaSecret) throw new BadRequestException("Set up two-step verification first.");
    if (!(await this.checkCode(user.mfaSecret, code))) {
      await this.audit.log(ctx, "auth.mfa_failed", "User", user.id, undefined, ip);
      throw new BadRequestException({ statusCode: 400, message: "That code is not correct.", fields: { code: "That code is not correct." } });
    }
    // Rotate the session token to prevent session-fixation on the now-elevated MFA session.
    const rotated = await this.sessions.markMfaVerified(ctx.sessionId);
    await this.audit.log(ctx, "auth.mfa_verified", "User", user.id, undefined, ip);
    return rotated ?? { token: null, maxAgeMs: 0 };
  }

  private async checkCode(encryptedSecret: string, code: string): Promise<boolean> {
    const r = await verifyTotp({ secret: decrypt(encryptedSecret), token: code, epochTolerance: 30 });
    return r.valid;
  }

  me(ctx: AuthContext) {
    return {
      user: { id: ctx.user.id, email: ctx.user.email, name: ctx.user.name, role: ctx.user.role },
      mfa: { enabled: ctx.user.mfaEnabled, verified: ctx.mfaVerified },
      mustChangePassword: ctx.user.mustChangePassword,
    };
  }
}
