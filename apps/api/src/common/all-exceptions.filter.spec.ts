import { describe, expect, it } from "vitest";
import Fastify from "fastify";
import cors from "@fastify/cors";
import { AllExceptionsFilter } from "./all-exceptions.filter.js";
import { allowedOrigins } from "../config.js";

describe("AllExceptionsFilter and Fastify upload limit error handling", () => {
  it("preserves CORS headers and returns 413 for oversized payloads", async () => {
    const app = Fastify();
    const allowedOrigin = "https://magicalmails.com";

    await app.register(cors, {
      origin: [allowedOrigin, "https://admin.magicalmails.com"],
      credentials: true,
      methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    });

    // Simulated 1KB limit for fast testing of bodyLimit mechanics
    app.addContentTypeParser("image/png", { parseAs: "buffer", bodyLimit: 1024 }, (_req, body, done) => done(null, body));

    app.put("/v1/designs/:id/panels/:panelId", async (req) => {
      return { ok: true, size: (req.body as Buffer).length };
    });

    // 1. Request within limit
    const validRes = await app.inject({
      method: "PUT",
      url: "/v1/designs/test-id/panels/front",
      headers: {
        origin: allowedOrigin,
        "content-type": "image/png",
      },
      payload: Buffer.alloc(100),
    });

    expect(validRes.statusCode).toBe(200);
    expect(validRes.headers["access-control-allow-origin"]).toBe(allowedOrigin);
    expect(validRes.headers["access-control-allow-credentials"]).toBe("true");

    // 2. Request exceeding limit -> 413 Payload Too Large
    const oversizedRes = await app.inject({
      method: "PUT",
      url: "/v1/designs/test-id/panels/front",
      headers: {
        origin: allowedOrigin,
        "content-type": "image/png",
      },
      payload: Buffer.alloc(2048),
    });

    expect(oversizedRes.statusCode).toBe(413);
    expect(oversizedRes.headers["access-control-allow-origin"]).toBe(allowedOrigin);
    expect(oversizedRes.headers["access-control-allow-credentials"]).toBe("true");
    const err = JSON.parse(oversizedRes.body);
    expect(err.statusCode).toBe(413);
  });

  it("AllExceptionsFilter extracts status code and attaches CORS headers for Fastify body parser errors", () => {
    const filter = new AllExceptionsFilter();
    let sentStatus = 0;
    let sentBody: any = null;
    const headersSet: Record<string, string> = {};

    const mockReply: any = {
      header: (k: string, v: string) => {
        headersSet[k.toLowerCase()] = v;
        return mockReply;
      },
      status: (code: number) => {
        sentStatus = code;
        return mockReply;
      },
      send: (body: any) => {
        sentBody = body;
        return mockReply;
      },
    };

    const origin = allowedOrigins[0] || "http://localhost:3000";
    const mockRequest: any = {
      method: "PUT",
      url: "/v1/designs/123/panels/front",
      headers: {
        origin,
      },
    };

    const mockHost: any = {
      switchToHttp: () => ({
        getResponse: () => mockReply,
        getRequest: () => mockRequest,
      }),
    };

    // Fastify CTP body too large error
    const fastifyError = new Error("Request body is too large");
    (fastifyError as any).statusCode = 413;
    (fastifyError as any).code = "FST_ERR_CTP_BODY_TOO_LARGE";

    filter.catch(fastifyError, mockHost);

    expect(sentStatus).toBe(413);
    expect(headersSet["access-control-allow-origin"]).toBe(origin);
    expect(headersSet["access-control-allow-credentials"]).toBe("true");
    expect(sentBody.statusCode).toBe(413);
    expect(sentBody.message).toBe("Request body is too large");
  });
});
