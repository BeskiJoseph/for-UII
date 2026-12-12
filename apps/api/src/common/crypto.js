import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { config } from "../config.js";
function key() {
    const k = Buffer.from(config.DATA_ENCRYPTION_KEY, "base64");
    // Dev key above is 33 bytes of text; always derive exactly 32 bytes.
    return k.length >= 32 ? k.subarray(0, 32) : Buffer.concat([k, Buffer.alloc(32 - k.length)]);
}
/** AES-256-GCM. Output is base64(iv | tag | ciphertext). */
export function encrypt(plain) {
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", key(), iv);
    const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), enc]).toString("base64");
}
export function decrypt(payload) {
    const buf = Buffer.from(payload, "base64");
    if (buf.length < 28) {
        throw new Error("Invalid encrypted payload: minimum 28 bytes required (12-byte IV + 16-byte auth tag).");
    }
    const d = createDecipheriv("aes-256-gcm", key(), buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8");
}
//# sourceMappingURL=crypto.js.map