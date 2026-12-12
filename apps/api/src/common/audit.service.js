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
import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
/**
 * Strips sensitive-sounding keys from an audit meta object so they are never persisted.
 * This is a defence-in-depth measure: call-sites should never pass raw DTOs, but this
 * ensures a mistake does not silently write passwords, tokens or keys into the audit log.
 */
const SENSITIVE_KEYS = /^(password|token|secret|hash|key|card|cvv|ssn|pin|otp|mfa|auth)/i;
function sanitizeMeta(meta) {
    return Object.fromEntries(Object.entries(meta).filter(([k]) => !SENSITIVE_KEYS.test(k)));
}
let AuditService = class AuditService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    /** Records who did what. Never put passwords, tokens or full card/address data in `meta`. */
    async log(actor, action, entity, entityId, meta, ip) {
        const safeMeta = meta ? sanitizeMeta(meta) : undefined;
        await this.prisma.auditLog
            .create({
            data: {
                actorId: actor?.user.id ?? null,
                actorEmail: actor?.user.email ?? null,
                action,
                entity,
                entityId: entityId ?? null,
                meta: (safeMeta ?? undefined),
                ip: ip ?? null,
            },
        })
            .catch(() => undefined);
    }
};
AuditService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaService)),
    __metadata("design:paramtypes", [PrismaService])
], AuditService);
export { AuditService };
//# sourceMappingURL=audit.service.js.map