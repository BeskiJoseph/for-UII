import { describe, expect, it } from "vitest";
import { BadRequestException } from "@nestjs/common";
import { StorageService } from "./storage.service.js";

describe("StorageService Key Validation & Path Traversal Defenses", () => {
  const service = new StorageService();
  const validateKey = (service as any).validateKey.bind(service);

  it("accepts valid alphanumeric storage keys", () => {
    expect(() => validateKey("panels/d-12345-front.png")).not.toThrow();
    expect(() => validateKey("uploads/proofs/2026/card-back.jpg")).not.toThrow();
  });

  it("blocks directory traversal attacks (..)", () => {
    expect(() => validateKey("../../../etc/passwd")).toThrow(BadRequestException);
    expect(() => validateKey("panels/../../secrets.json")).toThrow(BadRequestException);
  });

  it("blocks absolute path injection (leading /)", () => {
    expect(() => validateKey("/var/www/uploads/test.png")).toThrow(BadRequestException);
  });

  it("blocks Windows backslash path traversal (\\)", () => {
    expect(() => validateKey("panels\\..\\..\\secret")).toThrow(BadRequestException);
  });

  it("blocks null byte injection (\\0)", () => {
    expect(() => validateKey("panels/test.png\0.malicious")).toThrow(BadRequestException);
  });

  it("blocks double slashes (//)", () => {
    expect(() => validateKey("panels//double.png")).toThrow(BadRequestException);
  });

  it("blocks keys longer than 255 characters", () => {
    const longKey = "a/".repeat(130) + "file.png";
    expect(() => validateKey(longKey)).toThrow(BadRequestException);
  });
});
