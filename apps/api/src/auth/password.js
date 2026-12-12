import { hash, verify } from "@node-rs/argon2";
import { isStaffRole } from "@magicalmails/configuration";
// argon2id is the library default.
// CUSTOMER: OWASP minimum — fast enough for high-volume sign-ups.
// STAFF: Higher cost because staff accounts are high-value targets and logins are far less frequent.
const CUSTOMER_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 };
const STAFF_OPTIONS = { memoryCost: 65536, timeCost: 3, parallelism: 4 };
export const hashPassword = (password, role) => hash(password, role && isStaffRole(role) ? STAFF_OPTIONS : CUSTOMER_OPTIONS);
export async function verifyPassword(stored, password) {
    try {
        return await verify(stored, password);
    }
    catch {
        return false;
    }
}
/** Used to keep login timing similar whether or not the email exists. */
export const DUMMY_HASH = await hashPassword("not-a-real-password-for-timing-only");
/**
 * Common passwords (lowercase). Expanded beyond the original 10; a full Pwned-Passwords
 * integration is the recommended next step for production hardening.
 */
const COMMON = new Set([
    // Original set
    "password123", "1234567890", "qwertyuiop", "iloveyou123", "welcome1234", "letmein1234",
    "password1234", "admin12345", "changeme123", "magicalmails1",
    // Extended set
    "password", "password1", "password12", "passw0rd", "p@ssword", "p@ssw0rd",
    "123456789", "12345678", "1234567", "123456", "111111111", "000000000",
    "qwerty123", "qwerty1234", "qwertyui", "asdfghjkl", "zxcvbnm",
    "iloveyou", "iloveyou1", "sunshine1", "monkey123", "dragon123",
    "master123", "superman1", "batman123", "starwars1", "trustno1",
    "abc123456", "abcd1234", "letmein", "letmein1", "football1",
    "welcome1", "welcome12", "admin1234", "administrator", "root1234",
    "test123456", "guest1234", "user1234", "login1234", "secure123",
]);
/** Detects obvious sequential runs like "abcde", "12345", "zyxwv", "98765" */
function hasSequentialRun(password, length = 5) {
    const lower = password.toLowerCase();
    for (let i = 0; i <= lower.length - length; i++) {
        const codes = Array.from({ length }, (_, j) => lower.charCodeAt(i + j));
        const ascending = codes.every((c, j) => j === 0 || c === codes[j - 1] + 1);
        const descending = codes.every((c, j) => j === 0 || c === codes[j - 1] - 1);
        if (ascending || descending)
            return true;
    }
    return false;
}
/** Returns an error message, or null if the password is acceptable. */
export function passwordProblem(password, email, role) {
    const isStaff = role && isStaffRole(role);
    const minLen = isStaff ? 12 : 10;
    if (password.length < minLen)
        return `Use at least ${minLen} characters.`;
    if (password.length > 128)
        return "Use 128 characters or fewer.";
    const lower = password.toLowerCase();
    if (COMMON.has(lower))
        return "That password is too common. Choose something harder to guess.";
    const emailUser = email.split("@")[0].toLowerCase();
    if (emailUser.length >= 4 && lower.includes(emailUser)) {
        return "Your password should not contain your email name.";
    }
    if (/^(.)\1+$/.test(password))
        return "Choose a password with more variety.";
    if (hasSequentialRun(password))
        return "Avoid obvious sequences like 'abcde' or '12345'.";
    return null;
}
//# sourceMappingURL=password.js.map