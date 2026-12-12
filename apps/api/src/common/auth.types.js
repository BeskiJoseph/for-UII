// The Prisma-generated Role and the shared RBAC Role must stay in lockstep.
// This assignment fails to compile if the two enums ever drift apart.
const _roleParity = "CUSTOMER";
void _roleParity;
/** Different cookie names keep the customer site and the staff app on separate sessions, even on the same host. */
export const COOKIE_NAME = { shop: "pg_shop", staff: "pg_staff" };
export const SESSION_TTL_MS = {
    shop: 14 * 24 * 3600 * 1000,
    staff: 8 * 3600 * 1000,
};
//# sourceMappingURL=auth.types.js.map