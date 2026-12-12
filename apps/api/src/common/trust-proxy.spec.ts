import { describe, expect, it } from "vitest";
import fastify from "fastify";
import { parseTrustProxy } from "../config.js";

describe("parseTrustProxy and reverse proxy IP extraction", () => {
  it("resolves falsy strings to boolean false", () => {
    expect(parseTrustProxy("false")).toBe(false);
    expect(parseTrustProxy("")).toBe(false);
  });

  it("resolves boolean string true to boolean true", () => {
    expect(parseTrustProxy("true")).toBe(true);
  });

  it("resolves hop '1' and 'loopback' to loopback IP array", () => {
    expect(parseTrustProxy("1")).toEqual(["127.0.0.1", "::1"]);
    expect(parseTrustProxy("loopback")).toEqual(["127.0.0.1", "::1"]);
  });

  it("resolves single IP string to string", () => {
    expect(parseTrustProxy("127.0.0.1")).toBe("127.0.0.1");
  });

  it("resolves comma-separated IP list to an array", () => {
    expect(parseTrustProxy("127.0.0.1, 10.0.0.1")).toEqual(["127.0.0.1", "10.0.0.1"]);
  });

  it("correctly extracts genuine client IP behind loopback proxy without trusting spoofed headers", async () => {
    const tp = parseTrustProxy("1");
    const app = fastify({ trustProxy: tp as never });
    app.get("/ip", async (req) => ({ ip: req.ip, ips: req.ips }));
    await app.ready();

    // Attacker sends: "spoofed.attacker.ip"
    // Nginx appends: "203.0.113.195"
    // Socket remote address from Nginx is loopback: 127.0.0.1
    const res = await app.inject({
      method: "GET",
      url: "/ip",
      headers: {
        "x-forwarded-for": "spoofed.attacker.ip, 203.0.113.195",
      },
      remoteAddress: "127.0.0.1",
    });

    const body = res.json();
    expect(body.ip).toBe("203.0.113.195");
    expect(body.ips).toEqual(["127.0.0.1", "203.0.113.195"]);
  });
});
