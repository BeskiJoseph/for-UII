import { describe, expect, it, vi } from "vitest";
import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AuthGuard } from "./auth.guard.js";
import { COOKIE_NAME } from "./auth.types.js";
import type { SessionService } from "./session.service.js";

describe("AuthGuard Security, RBAC and CSRF Defenses", () => {
  const reflector = new Reflector();
  const mockSessions: Partial<SessionService> = {
    resolve: vi.fn(),
  };

  const createGuard = () => new AuthGuard(reflector, mockSessions as SessionService);

  const mockContext = (req: any, handlerOpts?: any) => {
    vi.spyOn(reflector, "getAllAndOverride").mockReturnValue(handlerOpts);
    return {
      switchToHttp: () => ({
        getRequest: () => req,
      }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as any;
  };

  describe("CSRF Defense in Depth", () => {
    it("rejects unsafe methods with Sec-Fetch-Site: cross-site", async () => {
      const guard = createGuard();
      const ctx = mockContext({
        method: "POST",
        headers: {
          "sec-fetch-site": "cross-site",
          origin: "http://localhost:3000",
        },
      });

      await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    });

    it("rejects unsafe methods with unknown Origin header", async () => {
      const guard = createGuard();
      const ctx = mockContext({
        method: "POST",
        headers: {
          "sec-fetch-site": "same-origin",
          origin: "https://evil-attacker.com",
        },
      });

      await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    });

    it("allows safe GET requests without CSRF check", async () => {
      const guard = createGuard();
      const ctx = mockContext(
        {
          method: "GET",
          headers: {},
        },
        undefined, // public route
      );

      const result = await guard.canActivate(ctx);
      expect(result).toBe(true);
    });
  });

  describe("Authentication & Session Verification", () => {
    it("allows public routes without authentication", async () => {
      const guard = createGuard();
      const ctx = mockContext({ method: "GET", headers: {} }, undefined);
      expect(await guard.canActivate(ctx)).toBe(true);
    });

    it("throws 401 Unauthorized when session cookie is missing", async () => {
      const guard = createGuard();
      const ctx = mockContext(
        {
          method: "GET",
          headers: {},
          cookies: {},
        },
        { audience: "shop" },
      );

      await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
    });

    it("throws 401 Unauthorized when session cookie is invalid", async () => {
      const guard = createGuard();
      vi.mocked(mockSessions.resolve!).mockResolvedValue(null);

      const ctx = mockContext(
        {
          method: "GET",
          headers: {},
          cookies: { [COOKIE_NAME.shop]: "invalid-token" },
        },
        { audience: "shop" },
      );

      await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
    });
  });

  describe("Role-Based Access Control (RBAC) & Privilege Escalation Prevention", () => {
    it("completely isolates audience boundary: shop session cookie cannot authenticate staff route (401 Unauthorized)", async () => {
      const guard = createGuard();
      const ctx = mockContext(
        {
          method: "GET",
          headers: {},
          cookies: { [COOKIE_NAME.shop]: "customer-token" },
        },
        { audience: "staff", roles: ["PRODUCTION"] },
      );

      await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
    });

    it("blocks CUSTOMER role from accessing routes with required staff roles (403 Forbidden)", async () => {
      const guard = createGuard();
      vi.mocked(mockSessions.resolve!).mockResolvedValue({
        sessionId: "sess-1",
        audience: "staff",
        user: { id: "u-1", email: "attacker@example.com", name: "Malicious User", role: "CUSTOMER", mfaEnabled: false, mustChangePassword: false },
        mfaVerified: true,
      });

      const ctx = mockContext(
        {
          method: "GET",
          headers: {},
          cookies: { [COOKIE_NAME.staff]: "valid-staff-token" },
        },
        { audience: "staff", roles: ["PRODUCTION"] },
      );

      await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    });

    it("blocks staff with DESIGNER role from PRODUCTION-only route (403 Forbidden)", async () => {
      const guard = createGuard();
      vi.mocked(mockSessions.resolve!).mockResolvedValue({
        sessionId: "sess-2",
        audience: "staff",
        user: { id: "u-2", email: "designer@example.com", name: "Designer Agent", role: "DESIGNER", mfaEnabled: true, mustChangePassword: false },
        mfaVerified: true,
      });

      const ctx = mockContext(
        {
          method: "GET",
          headers: {},
          cookies: { [COOKIE_NAME.staff]: "valid-staff-token" },
        },
        { audience: "staff", roles: ["PRODUCTION"] },
      );

      await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    });

    it("allows ADMIN role to pass staff routes implicitly", async () => {
      const guard = createGuard();
      vi.mocked(mockSessions.resolve!).mockResolvedValue({
        sessionId: "sess-admin",
        audience: "staff",
        user: { id: "u-admin", email: "admin@example.com", name: "Admin", role: "ADMIN", mfaEnabled: true, mustChangePassword: false },
        mfaVerified: true,
      });

      const ctx = mockContext(
        {
          method: "GET",
          headers: {},
          cookies: { [COOKIE_NAME.staff]: "valid-admin-token" },
        },
        { audience: "staff", roles: ["PRODUCTION"] },
      );

      const result = await guard.canActivate(ctx);
      expect(result).toBe(true);
    });
  });

  describe("Two-Factor Authentication (MFA) & Temporary Password Policies", () => {
    it("enforces MFA verification for staff routes", async () => {
      const guard = createGuard();
      vi.mocked(mockSessions.resolve!).mockResolvedValue({
        sessionId: "sess-staff",
        audience: "staff",
        user: { id: "u-staff", email: "staff@example.com", name: "Staff", role: "PRODUCTION", mfaEnabled: true, mustChangePassword: false },
        mfaVerified: false, // MFA not yet verified
      });

      const ctx = mockContext(
        {
          method: "GET",
          headers: {},
          cookies: { [COOKIE_NAME.staff]: "valid-staff-token" },
        },
        { audience: "staff", roles: ["PRODUCTION"] },
      );

      await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
    });

    it("blocks users who must change their temporary password", async () => {
      const guard = createGuard();
      vi.mocked(mockSessions.resolve!).mockResolvedValue({
        sessionId: "sess-staff",
        audience: "staff",
        user: { id: "u-staff", email: "staff@example.com", name: "Staff", role: "PRODUCTION", mfaEnabled: true, mustChangePassword: true },
        mfaVerified: true,
      });

      const ctx = mockContext(
        {
          method: "GET",
          headers: {},
          cookies: { [COOKIE_NAME.staff]: "valid-staff-token" },
        },
        { audience: "staff", roles: ["PRODUCTION"] },
      );

      await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    });
  });
});
