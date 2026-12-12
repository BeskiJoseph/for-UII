import { BadRequestException } from "@nestjs/common";
function checkPrototypePollution(obj, depth = 0) {
    if (!obj || typeof obj !== "object" || depth > 20)
        return;
    if (Array.isArray(obj)) {
        for (const item of obj)
            checkPrototypePollution(item, depth + 1);
        return;
    }
    for (const key of Object.getOwnPropertyNames(obj)) {
        if (key === "__proto__" || key === "constructor" || key === "prototype") {
            throw new BadRequestException("Invalid property key in payload.");
        }
        checkPrototypePollution(obj[key], depth + 1);
    }
}
/** Validates untrusted input. Throws 400 with per-field messages the UI can show. */
export function parse(schema, data) {
    checkPrototypePollution(data);
    const r = schema.safeParse(data);
    if (r.success)
        return r.data;
    const fields = {};
    for (const issue of r.error.issues) {
        const key = issue.path.join(".") || "_";
        fields[key] ??= issue.message;
    }
    throw new BadRequestException({ statusCode: 400, message: "Please check the highlighted fields.", fields });
}
//# sourceMappingURL=zod.js.map