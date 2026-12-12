"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSession, type User } from "@/lib/session";
import { getLocalUser } from "@/lib/demo-store";

/** Renders children for a signed-in customer or demo user. */
export function RequireUser({ children }: { children: (user: User) => React.ReactNode }) {
  const { user: sessionUser } = useSession();
  const router = useRouter();
  const path = usePathname();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const localUser = mounted ? getLocalUser() : null;
  const effectiveUser: User | null =
    sessionUser ??
    (localUser
      ? {
          id: localUser.id,
          name: localUser.name,
          email: localUser.email,
          role: "CUSTOMER",
        }
      : null);

  useEffect(() => {
    if (mounted && effectiveUser === null) {
      router.replace(`/login?next=${encodeURIComponent(path)}`);
    }
  }, [effectiveUser, mounted, router, path]);

  if (!effectiveUser) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center text-sm text-[#787f8d]" role="status">
        Verifying customer account...
      </div>
    );
  }

  return <>{children(effectiveUser)}</>;
}
