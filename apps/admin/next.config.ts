import type { NextConfig } from "next";

const apiOrigin = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // The staff app should never be indexed.
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  /**
   * HSTS: tell browsers to always use HTTPS for this origin.
   * max-age=63072000 = 2 years (meets Chrome's preload list minimum).
   */
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  // Content-Security-Policy is managed dynamically with per-request nonces in src/middleware.ts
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

