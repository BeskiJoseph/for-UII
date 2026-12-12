import type { NextConfig } from "next";

const apiOrigin = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  /**
   * HSTS: tell browsers to always use HTTPS for this origin.
   * max-age=63072000 = 2 years (meets Chrome's preload list minimum).
   * Remove or shorten this when testing on HTTP (e.g. localhost) — it is safe here because
   * Next.js only sets response headers; it does not enforce HTTPS itself.
   */
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  // Content-Security-Policy is set per request (with a nonce) in src/proxy.ts, the Next.js 16 name for middleware.
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    dangerouslyAllowSVG: false,
  },
  transpilePackages: ["@magicalmails/configuration", "@magicalmails/ui"],
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;

