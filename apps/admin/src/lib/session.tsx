"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { StaffRole } from "@magicalmails/configuration";
import { api, ApiError } from "./api";

export type Role = StaffRole;
export type Me = {
  user: { id: string; email: string; name: string; role: Role };
  mfa: { enabled: boolean; verified: boolean };
  mustChangePassword: boolean;
};

/** True when the signed-in user is the admin (owner). */
export const isAdmin = (me: Me | null | undefined): boolean => me?.user.role === "ADMIN";

/** True when the signed-in user has one of the given roles. */
export const hasRole = (me: Me | null | undefined, ...roles: Role[]): boolean => !!me && roles.includes(me.user.role);

type Ctx = {
  /** undefined while loading, null when signed out */
  me: Me | null | undefined;
  /** True when we could not reach the server after retrying, so we do not know whether you are signed in. */
  unreachable: boolean;
  refresh: () => Promise<Me | null>;
  logout: () => Promise<void>;
};

const SessionContext = createContext<Ctx | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null | undefined>(undefined);

  const [unreachable, setUnreachable] = useState(false);

  const refresh = useCallback(async () => {
    // Only a 401 means "signed out". Anything else (network blip, server busy, rate limit) is temporary, so
    // try again a few times instead of sending someone with a valid session back to the sign-in page.
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const r = await api<Me>("GET", "/staff/auth/me");
        setMe(r);
        setUnreachable(false);
        return r;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          setMe(null);
          setUnreachable(false);
          return null;
        }
        await new Promise((resolve) => setTimeout(resolve, 400 * 2 ** attempt));
      }
    }
    setUnreachable(true);
    return null;
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    await api("POST", "/staff/auth/logout", {}).catch(() => undefined);
    setMe(null);
  }, []);

  const value = useMemo(() => ({ me, unreachable, refresh, logout }), [me, unreachable, refresh, logout]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const c = useContext(SessionContext);
  if (!c) throw new Error("useSession must be used inside SessionProvider");
  return c;
}
