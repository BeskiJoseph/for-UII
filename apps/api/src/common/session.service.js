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
var SessionService_1;
import { Inject, Injectable, Logger } from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service.js";
import { SESSION_TTL_MS } from "./auth.types.js";
const hash = (token) => createHash("sha256").update(token).digest("hex");
let SessionService = SessionService_1 = class SessionService {
    prisma;
    logger = new Logger(SessionService_1.name);
    constructor(prisma) {
        this.prisma = prisma;
    }
    /**
     * Prune expired sessions on startup. This keeps the sessions table lean and removes
     * stale sign-in history from the database. In a high-traffic deployment, also schedule
     * this as a recurring cron job (e.g. every 4 hours).
     */
    async onModuleInit() {
        try {
            const { count } = await this.prisma.session.deleteMany({
                where: { expiresAt: { lt: new Date() } },
            });
            if (count > 0)
                this.logger.log(`Pruned ${count} expired session(s) on startup.`);
        }
        catch {
            // Non-fatal: if the DB is briefly unreachable at startup the existing connect logic will surface the error.
        }
    }
    async create(userId, audience, mfaVerified, ip, userAgent) {
        const token = randomBytes(32).toString("base64url");
        await this.prisma.session.create({
            data: {
                tokenHash: hash(token),
                userId,
                audience,
                mfaVerified,
                expiresAt: new Date(Date.now() + SESSION_TTL_MS[audience]),
                ip: ip ?? null,
                userAgent: userAgent?.slice(0, 300) ?? null,
            },
        });
        return { token, maxAgeMs: SESSION_TTL_MS[audience] };
    }
    /** Looks up a session by cookie token. Returns null if missing, expired, or the user is disabled. */
    async resolve(token, audience) {
        const s = await this.prisma.session.findUnique({
            where: { tokenHash: hash(token) },
            include: { user: true },
        });
        if (!s || s.audience !== audience)
            return null;
        if (s.expiresAt.getTime() < Date.now() || !s.user.active) {
            await this.prisma.session.delete({ where: { id: s.id } }).catch(() => undefined);
            return null;
        }
        // Touch at most once a minute to keep writes low.
        if (Date.now() - s.lastSeenAt.getTime() > 60_000) {
            await this.prisma.session.update({ where: { id: s.id }, data: { lastSeenAt: new Date() } }).catch(() => undefined);
        }
        return {
            sessionId: s.id,
            audience,
            mfaVerified: s.mfaVerified,
            user: {
                id: s.user.id,
                email: s.user.email,
                name: s.user.name,
                role: s.user.role,
                mfaEnabled: s.user.mfaEnabled,
                mustChangePassword: s.user.mustChangePassword,
            },
        };
    }
    /**
     * Rotates the session token after MFA verification.
     *
     * A stolen pre-MFA session cookie would otherwise allow an attacker to wait until the
     * legitimate user completes MFA and then hijack the now-elevated session. Rotating the
     * token ensures only the legitimate client (the one that receives the new Set-Cookie) can
     * use the elevated session.
     *
     * Returns the new token so the controller can re-set the cookie.
     */
    async markMfaVerified(sessionId) {
        const existing = await this.prisma.session.findUnique({ where: { id: sessionId } });
        if (!existing)
            return null;
        const newToken = randomBytes(32).toString("base64url");
        await this.prisma.session.update({
            where: { id: sessionId },
            data: {
                mfaVerified: true,
                tokenHash: hash(newToken),
            },
        });
        const maxAgeMs = SESSION_TTL_MS[existing.audience] ?? SESSION_TTL_MS.staff;
        return { token: newToken, maxAgeMs };
    }
    async destroy(sessionId) {
        await this.prisma.session.deleteMany({ where: { id: sessionId } });
    }
    /** Signs the user out everywhere (used after password change or account disable). */
    async destroyAllForUser(userId, exceptSessionId) {
        await this.prisma.session.deleteMany({
            where: { userId, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
        });
    }
    /** Returns all active sessions for a user so they can review sign-in activity. */
    async listForUser(userId) {
        return this.prisma.session.findMany({
            where: { userId, expiresAt: { gt: new Date() } },
            select: {
                id: true,
                audience: true,
                mfaVerified: true,
                ip: true,
                userAgent: true,
                lastSeenAt: true,
                createdAt: true,
            },
            orderBy: { lastSeenAt: "desc" },
        });
    }
};
SessionService = SessionService_1 = __decorate([
    Injectable(),
    __param(0, Inject(PrismaService)),
    __metadata("design:paramtypes", [PrismaService])
], SessionService);
export { SessionService };
//# sourceMappingURL=session.service.js.map