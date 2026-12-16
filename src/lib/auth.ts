/**
 * Session + role access rules. Uses only Web Crypto so it runs in src/proxy.ts
 * as well as in route handlers. The proxy enforces these rules on every page
 * and every /api/* route; DashboardLayout only mirrors them for navigation.
 */

export const ROLES = ['ADMIN', 'LOANS', 'INVESTORS', 'FINANCE'] as const;
export type Role = (typeof ROLES)[number];

export const SESSION_COOKIE = 'edualliance_session';
export const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60; // 12 hours

export const isRole = (value: unknown): value is Role =>
    typeof value === 'string' && (ROLES as readonly string[]).includes(value);

/** Landing page for each role after login. */
export const ROLE_HOME: Record<Role, string> = {
    ADMIN: '/dashboard',
    LOANS: '/loans',
    INVESTORS: '/investors',
    FINANCE: '/expenses',
};

// Same map as DashboardLayout: ADMIN everything; LOANS loans; INVESTORS
// investors; FINANCE expenses + payroll.
const PAGE_ACCESS: Record<Exclude<Role, 'ADMIN'>, string[]> = {
    LOANS: ['/loans'],
    INVESTORS: ['/investors'],
    FINANCE: ['/expenses', '/payroll'],
};

type ApiRule = { prefix: string; methods?: string[] };

// API access per role. Besides its own module, a role gets only the reads and
// writes its pages actually make (e.g. the investor payout modal logs payouts
// as expenses; the expenses page reads investors for upcoming liabilities).
const API_ACCESS: Record<Exclude<Role, 'ADMIN'>, ApiRule[]> = {
    LOANS: [{ prefix: '/api/loans' }],
    INVESTORS: [
        { prefix: '/api/investors' },
        { prefix: '/api/expenses', methods: ['GET', 'POST'] },
    ],
    FINANCE: [
        { prefix: '/api/expenses' },
        { prefix: '/api/payroll' },
        { prefix: '/api/employees' },
        { prefix: '/api/investors', methods: ['GET'] },
    ],
};

const underPrefix = (pathname: string, prefix: string) =>
    pathname === prefix || pathname.startsWith(prefix + '/');

export function canAccessPage(role: Role, pathname: string): boolean {
    if (role === 'ADMIN') return true;
    return PAGE_ACCESS[role].some(p => underPrefix(pathname, p));
}

export function canAccessApi(role: Role, pathname: string, method: string): boolean {
    // Session info / logout are open to any signed-in role
    if (underPrefix(pathname, '/api/auth')) return true;
    if (role === 'ADMIN') return true;
    const m = method.toUpperCase();
    return API_ACCESS[role].some(rule =>
        underPrefix(pathname, rule.prefix) && (!rule.methods || rule.methods.includes(m) || m === 'HEAD' && rule.methods.includes('GET'))
    );
}

// ---- Signed session token: "<role>.<expiresAtMs>.<base64url HMAC-SHA256>" ----

const encoder = new TextEncoder();

/**
 * Signing secret: SESSION_SECRET when set; otherwise derived from DATABASE_URL,
 * which every deployment already has and is never sent to the browser.
 */
function sessionSecret(): string | null {
    return process.env.SESSION_SECRET || process.env.DATABASE_URL || process.env.DIRECT_URL || null;
}

const toBase64Url = (bytes: ArrayBuffer): string => {
    let bin = '';
    new Uint8Array(bytes).forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

async function hmac(payload: string): Promise<string | null> {
    const secret = sessionSecret();
    if (!secret) return null;
    const keyBytes = await crypto.subtle.digest('SHA-256', encoder.encode(`edualliance-session-v1|${secret}`));
    const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return toBase64Url(await crypto.subtle.sign('HMAC', key, encoder.encode(payload)));
}

const safeEqual = (a: string, b: string): boolean => {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
};

export async function createSessionToken(role: Role): Promise<string | null> {
    const payload = `${role}.${Date.now() + SESSION_MAX_AGE_SECONDS * 1000}`;
    const sig = await hmac(payload);
    return sig ? `${payload}.${sig}` : null;
}

/** Returns the role for a valid, unexpired token, else null. */
export async function verifySessionToken(token: string | undefined | null): Promise<Role | null> {
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [role, expires, sig] = parts;
    if (!isRole(role)) return null;
    const expiresAt = Number(expires);
    if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return null;
    const expected = await hmac(`${role}.${expires}`);
    if (!expected || !safeEqual(sig, expected)) return null;
    return role;
}
