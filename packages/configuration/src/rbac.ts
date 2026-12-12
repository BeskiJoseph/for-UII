/**
 * Role-based access control, shared by the API (enforcement) and the admin UI (what to show).
 *
 * Three staff roles, checked directly — no permission matrix:
 *   - ADMIN      the owner: can do everything (and everything Designer and Production can).
 *   - DESIGNER   creates and publishes cards in the studio; sees only the studio.
 *   - PRODUCTION works the print queue; sees only the queue.
 * Plus CUSTOMER, who shops and is never a staff role.
 */

export const STAFF_ROLES = ["ADMIN", "DESIGNER", "PRODUCTION"] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];
export type Role = "CUSTOMER" | StaffRole;

export const isStaffRole = (r: string): r is StaffRole => (STAFF_ROLES as readonly string[]).includes(r);

/** Human labels for staff roles, shown in the admin UI. */
export const ROLE_LABEL: Record<StaffRole, string> = {
  ADMIN: "Admin",
  DESIGNER: "Designer",
  PRODUCTION: "Printing & Production",
};

export const ROLE_DESCRIPTION: Record<StaffRole, string> = {
  ADMIN: "The owner. Manages cards, orders, refunds and the team, and can do everything a designer or production worker can.",
  DESIGNER: "Creates and uploads cards for customers in the design studio. Designs go live when the designer publishes them.",
  PRODUCTION: "Works the print queue: prints paid orders and marks them shipped with tracking.",
};

/** Each role's own home screen in the admin app. */
export const ROLE_HOME: Record<StaffRole, string> = {
  ADMIN: "/",
  DESIGNER: "/studio",
  PRODUCTION: "/queue",
};

export const homeFor = (role: Role): string => (role === "CUSTOMER" ? "/" : ROLE_HOME[role]);
