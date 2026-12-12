import { BadRequestException } from "@nestjs/common";
import type { z } from "zod";

function checkPrototypePollution(obj: unknown, depth = 0): void {
  if (!obj || typeof obj !== "object" || depth > 20) return;
  if (Array.isArray(obj)) {
    for (const item of obj) checkPrototypePollution(item, depth + 1);
    return;
  }
  for (const key of Object.getOwnPropertyNames(obj)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") {
      throw new BadRequestException("Invalid property key in payload.");
    }
    checkPrototypePollution((obj as Record<string, unknown>)[key], depth + 1);
  }
}

/** Validates untrusted input. Throws 400 with per-field messages the UI can show. */
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  checkPrototypePollution(data);
  const r = schema.safeParse(data);
  if (r.success) return r.data;
  const fields: Record<string, string> = {};
  for (const issue of r.error.issues) {
    const key = issue.path.join(".") || "_";
    fields[key] ??= issue.message;
  }
  throw new BadRequestException({ statusCode: 400, message: "Please check the highlighted fields.", fields });
}
