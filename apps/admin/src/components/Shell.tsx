"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ROLE_LABEL } from "@magicalmails/configuration";
import { NAV, canOpen, homeFor, itemForPath, labelFor, type NavGroup } from "@/lib/nav";
import { useSession } from "@/lib/session";

const GROUP_ORDER: NavGroup[] = ["Work", "Catalogue", "Administration"];

/**
 * Page frame. Sends anyone who is not fully signed in (password changed and two-step passed) to /login,
 * and sends anyone who opens a screen outside their role's workspace to their own home.
 * The `admin` prop is kept so existing pages compile; the guard is now driven by the route itself.
 */
export function Shell({ children }: { children: React.ReactNode; admin?: boolean }) {
  const { me, logout, unreachable, refresh } = useSession();
  const router = useRouter();
  const path = usePathname();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const signedIn = !!me && !me.mustChangePassword && me.mfa.verified;
  const item = itemForPath(path);
  const allowed = !item || canOpen(me, item);
  const home = homeFor(me);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [path]);

  useEffect(() => {
    if (me === null || (me && (me.mustChangePassword || !me.mfa.verified))) router.replace("/login");
    else if (signedIn && !allowed && home !== path && home !== "/login") router.replace(home);
  }, [me, signedIn, allowed, home, path, router]);

  if (!me && unreachable) {
    return (
      <div className="mx-auto max-w-lg p-6 sm:p-10">
        <h1 className="text-2xl font-semibold sm:text-3xl">Can&rsquo;t reach the server</h1>
        <p className="mt-2 text-muted">Check your connection. You have not been signed out.</p>
        <button className="btn btn-primary mt-6" onClick={() => void refresh()}>Try again</button>
      </div>
    );
  }
  if (!me || !signedIn) {
    return <div className="p-6 text-muted sm:p-10" role="status">Loading…</div>;
  }

  if (!allowed) {
    return (
      <div className="mx-auto max-w-lg p-6 sm:p-10">
        <h1 className="text-2xl font-semibold sm:text-3xl">Not available</h1>
        <p className="mt-2 text-muted">This screen is not part of your role&rsquo;s workspace.</p>
        {home !== path && <Link href={home} className="btn btn-primary mt-6">Go to my workspace</Link>}
      </div>
    );
  }

  const role = me.user.role;
  const links = NAV.filter((n) => canOpen(me, n));
  // Section headings only help when there are enough links to need grouping.
  const grouped = links.length >= 6;

  return (
    <div className="grid min-h-dvh max-w-full overflow-x-clip md:grid-cols-[230px_1fr]">
      <aside className="min-w-0 max-w-full border-b border-border bg-surface md:border-b-0 md:border-r">
        {/* Header bar on mobile & sidebar header on desktop */}
        <div className="flex items-center justify-between gap-2 p-3 sm:p-4 md:block">
          <div>
            <p className="font-heading text-lg font-semibold sm:text-xl">Magical Mails <span className="text-muted">Studio</span></p>
            <p className="text-xs uppercase tracking-wider text-muted md:mt-1">{ROLE_LABEL[role]}</p>
          </div>
          <button
            type="button"
            className="btn btn-ghost !px-2.5 md:hidden"
            aria-expanded={mobileNavOpen}
            aria-label={mobileNavOpen ? "Close menu" : "Open menu"}
            onClick={() => setMobileNavOpen((o) => !o)}
          >
            {mobileNavOpen ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </button>
        </div>

        {/* Mobile dropdown drawer */}
        {mobileNavOpen && (
          <div className="border-t border-border bg-surface p-4 shadow-lg md:hidden">
            <div className="mb-3 rounded-[var(--radius-sm)] border border-border bg-paper p-3 text-sm">
              <p className="font-semibold">{me.user.name}</p>
              <p className="truncate text-xs text-muted">{me.user.email}</p>
              <p className="mt-1 text-xs font-medium text-secondary">{ROLE_LABEL[role]}</p>
            </div>
            <nav aria-label="Main (mobile drawer)" className="flex flex-col gap-2">
              {GROUP_ORDER.map((group) => {
                const inGroup = links.filter((l) => l.group === group);
                if (inGroup.length === 0) return null;
                return (
                  <div key={group} className="flex flex-col gap-1">
                    {grouped && <p className="px-2 pt-2 text-xs font-semibold uppercase tracking-wider text-muted">{group}</p>}
                    {inGroup.map((l) => {
                      const active = l.href === "/" ? path === "/" : path === l.href || path.startsWith(`${l.href}/`);
                      return (
                        <Link
                          key={l.href}
                          href={l.href}
                          aria-current={active ? "page" : undefined}
                          className={`btn justify-start ${active ? "btn-secondary" : "btn-ghost"}`}
                          onClick={() => setMobileNavOpen(false)}
                        >
                          {labelFor(me, l)}
                        </Link>
                      );
                    })}
                  </div>
                );
              })}
              <div className="mt-3 border-t border-border pt-3">
                <button
                  className="btn btn-danger w-full"
                  onClick={async () => {
                    setMobileNavOpen(false);
                    await logout();
                    router.replace("/login");
                  }}
                >
                  Sign out
                </button>
              </div>
            </nav>
          </div>
        )}

        {/* Desktop sidebar navigation */}
        <nav aria-label="Main" className="hidden px-2 pb-2 md:flex md:flex-col md:gap-1 md:pb-0">
          {GROUP_ORDER.map((group) => {
            const inGroup = links.filter((l) => l.group === group);
            if (inGroup.length === 0) return null;
            return (
              <div key={group} className="flex flex-col gap-1">
                {grouped && <p className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wider text-muted">{group}</p>}
                {inGroup.map((l) => {
                  const active = l.href === "/" ? path === "/" : path === l.href || path.startsWith(`${l.href}/`);
                  return (
                    <Link
                      key={l.href}
                      href={l.href}
                      aria-current={active ? "page" : undefined}
                      className={`btn justify-start ${active ? "btn-secondary" : "btn-ghost"}`}
                    >
                      {labelFor(me, l)}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Desktop profile & sign out */}
        <div className="hidden border-t border-border p-4 text-sm md:mt-6 md:block">
          <p className="font-medium">{me.user.name}</p>
          <p className="truncate text-muted">{me.user.email}</p>
          <button
            className="btn btn-ghost btn-sm mt-2 !px-0"
            onClick={async () => {
              await logout();
              router.replace("/login");
            }}
          >
            Sign out
          </button>
        </div>
      </aside>
      <main id="main" className="min-w-0 p-3 sm:p-6 md:p-8">
        {children}
      </main>
    </div>
  );
}

export function PageTitle({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
      <h1 className="text-2xl font-semibold sm:text-3xl md:text-4xl">{title}</h1>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
