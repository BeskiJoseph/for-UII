import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import type { AuthContext } from "./auth.types.js";

/**
 * Strips sensitive-sounding keys from an audit meta object so they are never persisted.
 * This is a defence-in-depth measure: call-sites should never pass raw DTOs, but this
 * ensures a mistake does not silently write passwords, tokens or keys into the audit log.
 */
const SENSITIVE_KEYS = /^(password|token|secret|hash|key|card|cvv|ssn|pin|otp|mfa|auth)/i;

function sanitizeMeta(meta: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(meta).filter(([k]) => !SENSITIVE_KEYS.test(k)),
  );
}

@Injectable()
export class AuditService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /** Records who did what. Never put passwords, tokens or full card/address data in `meta`. */
  async log(
    actor: Pick<AuthContext, "user"> | null,
    action: string,
    entity: string,
    entityId?: string,
    meta?: Record<string, unknown>,
    ip?: string,
  ) {
    const safeMeta = meta ? sanitizeMeta(meta) : undefined;
    await this.prisma.auditLog
      .create({
        data: {
          actorId: actor?.user.id ?? null,
          actorEmail: actor?.user.email ?? null,
          action,
          entity,
          entityId: entityId ?? null,
          meta: (safeMeta ?? undefined) as never,
          ip: ip ?? null,
        },
      })
      .catch(() => undefined);
  }
}
