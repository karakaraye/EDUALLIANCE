import { scryptSync, timingSafeEqual } from 'crypto';
import type { Role } from './auth';

/**
 * Login passwords, checked only on the server (import this from route handlers only). Stored as salted scrypt hashes
 * ("scrypt$<saltHex>$<hashHex>"). The defaults are the existing passwords:
 *   ADMIN admin123 · LOANS loans123 · INVESTORS investors123 · FINANCE finance123
 * To change one, set AUTH_PASSWORD_HASH_<ROLE> to a hash from
 * `node scripts/hash-password.mjs <new password>`.
 */
const DEFAULT_HASHES: Record<Role, string> = {
    ADMIN: 'scrypt$af10e9eba3c591b2bf42bdd3eb7cacfd$e55c0f1771f0f06844fbf16b95a727c8170589572060936c62bb7bac8b82b72b',
    LOANS: 'scrypt$49b80bb6900919c49cb32034ece3f46e$43677a8234a4ef1b4c8599a824cb0c29b036ae108ca18013d3586837b879d094',
    INVESTORS: 'scrypt$59693ebc183bec92034531e101297788$6159b97fae0394338e72a4acdf824edf9dedc093bfb8723d74c26a84f5a03ae9',
    FINANCE: 'scrypt$50c73e7b4aa1be44e2112abcc576eb25$26495aa3215a16c6b7f5fbb8e26d2fffea8463a39e009b69f54057e6c212ba0c',
};

const passwordHashFor = (role: Role): string =>
    process.env[`AUTH_PASSWORD_HASH_${role}`]?.trim() || DEFAULT_HASHES[role];

export function checkPassword(role: Role, password: string): boolean {
    const [scheme, saltHex, hashHex] = passwordHashFor(role).split('$');
    if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
    const expected = Buffer.from(hashHex, 'hex');
    const actual = scryptSync(password, saltHex, expected.length);
    return actual.length === expected.length && timingSafeEqual(actual, expected);
}
