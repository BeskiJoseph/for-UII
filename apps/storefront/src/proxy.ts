import { NextResponse, type NextRequest } from "next/server";

/**
 * Razorpay Standard Checkout needs: checkout.js (script), an iframe from api./checkout.razorpay.com (frame) and
 * API/analytics calls (connect). Nothing else is opened up, and the nonce + strict-dynamic policy is unchanged.
 */
const RAZORPAY_SCRIPT = "https://checkout.razorpay.com";
const RAZORPAY_FRAMES = "https://api.razorpay.com https://checkout.razorpay.com";
const RAZORPAY_CONNECT = "https://api.razorpay.com https://checkout.razorpay.com https://lumberjack.razorpay.com https://lumberjack-cx.razorpay.com";
const RAZORPAY_IMG = "https://cdn.razorpay.com";

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isProd = process.env.NODE_ENV === "production";
  const apiOrigin = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

  // Check if route requires dynamic execution & per-request nonce (checkout, design editor, customer account)
  const isDynamicRoute =
    pathname.startsWith("/checkout") ||
    pathname.startsWith("/cart") ||
    pathname.startsWith("/design") ||
    pathname.startsWith("/account") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/signup") ||
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/reset-password");

  let scriptSrcDirective: string;
  let nonce: string | undefined;

  if (isProd) {
    if (isDynamicRoute) {
      // Production dynamic routes: Strict nonce-based CSP
      nonce = Buffer.from(crypto.randomUUID()).toString("base64");
      scriptSrcDirective = `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' ${RAZORPAY_SCRIPT}`;
    } else {
      // Production cacheable public pages: Omit per-request nonce for static/ISR caching
      scriptSrcDirective = `script-src 'self' ${RAZORPAY_SCRIPT}`;
    }
  } else {
    // Development mode: Next.js Turbopack, HMR, and inline scripts (self.__next_r) require unsafe-inline and unsafe-eval
    scriptSrcDirective = `script-src 'self' 'unsafe-inline' 'unsafe-eval' ${RAZORPAY_SCRIPT}`;
  }

  // Build Content-Security-Policy
  const directives = [
    "default-src 'self'",
    scriptSrcDirective,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${apiOrigin} http://localhost:4000 ${RAZORPAY_IMG}`,
    "font-src 'self'",
    `connect-src 'self' ${apiOrigin} http://localhost:4000 ${RAZORPAY_CONNECT}`,
    `frame-src ${RAZORPAY_FRAMES}`,
    "worker-src 'self' blob:",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(isProd ? ["upgrade-insecure-requests"] : []),
  ];

  const cspHeader = directives.join("; ");

  // Forward nonce and CSP to Next.js rendering pipeline via request headers
  const requestHeaders = new Headers(request.headers);
  if (nonce) {
    requestHeaders.set("x-nonce", nonce);
  }
  requestHeaders.set("Content-Security-Policy", cspHeader);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  // Set CSP on the HTTP response for browser enforcement
  response.headers.set("Content-Security-Policy", cspHeader);

  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
