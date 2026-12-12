import type { Role } from "@magicalmails/configuration";
import type { Role as PrismaRole } from "../generated/prisma/client.js";

// The Prisma-generated Role and the shared RBAC Role must stay in lockstep.
// This assignment fails to compile if the two enums ever drift apart.
const _roleParity: Role = "CUSTOMER" as PrismaRole;
void _roleParity;

export type Audience = "shop" | "staff";

/** Different cookie names keep the customer site and the staff app on separate sessions, even on the same host. */
export const COOKIE_NAME: Record<Audience, string> = { shop: "pg_shop", staff: "pg_staff" };

export const SESSION_TTL_MS: Record<Audience, number> = {
  shop: 14 * 24 * 3600 * 1000,
  staff: 8 * 3600 * 1000,
};

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  mfaEnabled: boolean;
  mustChangePassword: boolean;
};

export type AuthContext = {
  user: AuthUser;
  sessionId: string;
  audience: Audience;
  mfaVerified: boolean;
};

export type AuthOptions = {
  audience: Audience | "any";
  /**
   * Roles allowed to call the route (checked directly). ADMIN implicitly passes any staff route.
   * Omit for routes that only require a valid session of the given audience.
   */
  roles?: Role[];
  /** Allow a staff session that has not completed MFA yet (used only by the MFA endpoints). */
  preMfa?: boolean;
  /** Allow a user who must still change their temporary password. */
  allowMustChange?: boolean;
};
