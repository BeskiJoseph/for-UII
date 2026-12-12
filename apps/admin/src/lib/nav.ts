import { homeFor as roleHome, type StaffRole } from "@magicalmails/configuration";
import type { Me } from "./session";

export type NavGroup = "Work" | "Catalogue" | "Administration";

export type NavItem = {
  href: string;
  label: string;
  /** Roles allowed to open the screen. ADMIN always passes. */
  roles: StaffRole[];
  group: NavGroup;
};

/**
 * Every screen in the admin app and who can open it. This is the single source for the sidebar,
 * the per-page guard in Shell, and the post-login landing page. The API still enforces access
 * on every request; this only decides what is shown.
 */
export const NAV: NavItem[] = [
  { href: "/", label: "Overview", roles: ["ADMIN"], group: "Work" },
  { href: "/queue", label: "Print queue", roles: ["ADMIN", "PRODUCTION"], group: "Work" },
  { href: "/orders", label: "Orders", roles: ["ADMIN"], group: "Work" },
  { href: "/review", label: "Template approval", roles: ["ADMIN"], group: "Work" },
  { href: "/studio", label: "Design studio", roles: ["ADMIN", "DESIGNER"], group: "Work" },
  { href: "/products", label: "Card types", roles: ["ADMIN"], group: "Catalogue" },
  { href: "/materials", label: "Materials", roles: ["ADMIN"], group: "Catalogue" },
  { href: "/settings", label: "Production settings", roles: ["ADMIN"], group: "Administration" },
  { href: "/team", label: "Team", roles: ["ADMIN"], group: "Administration" },
  { href: "/audit", label: "Audit history", roles: ["ADMIN"], group: "Administration" },
];

export const canOpen = (me: Me | null | undefined, item: NavItem) => !!me && item.roles.includes(me.user.role);

export const labelFor = (_me: Me | null | undefined, item: NavItem) => item.label;

/** The nav item that owns a path (longest matching prefix), or undefined for paths outside the nav. */
export function itemForPath(path: string): NavItem | undefined {
  return NAV.filter((n) => (n.href === "/" ? path === "/" : path === n.href || path.startsWith(`${n.href}/`))).sort(
    (a, b) => b.href.length - a.href.length,
  )[0];
}

/** Where to send a signed-in person: their role's home, or the first screen they are allowed to open. */
export function homeFor(me: Me | null | undefined): string {
  if (!me) return "/login";
  const preferred = roleHome(me.user.role);
  const item = itemForPath(preferred);
  if (item && canOpen(me, item)) return preferred;
  return NAV.find((n) => canOpen(me, n))?.href ?? "/login";
}
