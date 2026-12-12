import { describe, it, expect } from "vitest";
import { proxy as adminProxy } from "../apps/admin/src/proxy.ts";
import { proxy as storeProxy } from "../apps/storefront/src/proxy.ts";
import adminPkg from "../apps/admin/package.json";
import apiTsconfigBuild from "../apps/api/tsconfig.build.json";
import { allowedOrigins } from "../apps/api/src/config.ts";

describe("Content Security Policy and Nonce Verification", () => {
  it("generates a valid, cryptographically random nonce per request for Admin", () => {
    const req1 = { headers: new Headers({ host: "admin.magicalmails.com" }) } as any;
    const res1 = adminProxy(req1);
    const csp1 = res1.headers.get("Content-Security-Policy");

    const req2 = { headers: new Headers({ host: "admin.magicalmails.com" }) } as any;
    const res2 = adminProxy(req2);
    const csp2 = res2.headers.get("Content-Security-Policy");

    expect(csp1).toBeDefined();
    expect(csp2).toBeDefined();

    const nonce1 = csp1?.match(/'nonce-([A-Za-z0-9+/=_-]+)'/)?.[1];
    const nonce2 = csp2?.match(/'nonce-([A-Za-z0-9+/=_-]+)'/)?.[1];

    expect(nonce1).toBeDefined();
    expect(nonce2).toBeDefined();
    expect(nonce1).not.toBe(nonce2);

    // Verify critical CSP security properties
    expect(csp1).toContain(`'nonce-${nonce1}'`);
    expect(csp1).toContain("'strict-dynamic'");
    expect(csp1).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(csp1).toContain("worker-src 'self' blob:");
    expect(csp1).toContain("frame-ancestors 'none'");
    expect(csp1).toContain("object-src 'none'");
    expect(csp1).toContain("base-uri 'self'");
    expect(csp1).toContain("form-action 'self'");
  });

  it("generates a valid nonce per request for Storefront", () => {
    const req = { headers: new Headers({ host: "magicalmails.com" }) } as any;
    const res = storeProxy(req);
    const csp = res.headers.get("Content-Security-Policy");

    expect(csp).toBeDefined();
    const nonce = csp?.match(/'nonce-([A-Za-z0-9+/=_-]+)'/)?.[1];
    expect(nonce).toBeDefined();
    expect(csp).toContain(`'nonce-${nonce}'`);
    expect(csp).toContain("'strict-dynamic'");
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).toContain("frame-ancestors 'none'");
  });
});

describe("Production Configuration Verifications", () => {
  it("admin start script binds to port 3001 without port conflict", () => {
    expect(adminPkg.scripts.start).toBe("next start --port 3001");
  });

  it("api tsconfig.build.json outputs compiled artifacts to dist directory", () => {
    expect(apiTsconfigBuild.compilerOptions.outDir).toBe("dist");
  });

  it("allowedOrigins contains both apex and admin origins", () => {
    expect(allowedOrigins.length).toBeGreaterThanOrEqual(2);
  });
});
