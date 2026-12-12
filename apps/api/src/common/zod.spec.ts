import { describe, expect, it } from "vitest";
import { BadRequestException } from "@nestjs/common";
import { z } from "zod";
import { parse } from "./zod.js";

describe("Input Validation & Prototype Pollution Defenses (common/zod.ts)", () => {
  const testSchema = z.object({
    email: z.string().email(),
    quantity: z.number().int().positive(),
    metadata: z.record(z.string(), z.any()).optional(),
  });

  it("successfully parses valid input payloads", () => {
    const data = { email: "customer@example.com", quantity: 5 };
    const parsed = parse(testSchema, data);
    expect(parsed).toEqual(data);
  });

  it("throws 400 BadRequest with field-level errors when schema validation fails", () => {
    const data = { email: "not-an-email", quantity: -1 };
    try {
      parse(testSchema, data);
      expect.fail("Expected BadRequestException");
    } catch (err: any) {
      expect(err).toBeInstanceOf(BadRequestException);
      const res = err.getResponse();
      expect(res.fields.email).toBeDefined();
      expect(res.fields.quantity).toBeDefined();
    }
  });

  it("blocks direct prototype pollution injection (__proto__)", () => {
    const maliciousPayload = JSON.parse('{"email": "test@example.com", "quantity": 1, "__proto__": {"polluted": true}}');
    expect(() => parse(testSchema, maliciousPayload)).toThrow(BadRequestException);
  });

  it("blocks constructor property injection", () => {
    const maliciousPayload = JSON.parse('{"email": "test@example.com", "quantity": 1, "constructor": {"prototype": {"polluted": true}}}');
    expect(() => parse(testSchema, maliciousPayload)).toThrow(BadRequestException);
  });

  it("blocks deeply nested prototype pollution payloads", () => {
    const nestedMalicious = JSON.parse('{"email": "test@example.com", "quantity": 1, "metadata": {"safe": true, "nested": {"__proto__": {}}}}');
    expect(() => parse(testSchema, nestedMalicious)).toThrow(BadRequestException);
  });
});
