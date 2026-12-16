import { NextRequest, NextResponse } from 'next/server';
import { ROLE_HOME, SESSION_COOKIE, canAccessApi, canAccessPage, verifySessionToken } from '@/lib/auth';

/**
 * Server-side access control for every page and every /api/* route
 * (Next 16 "proxy", formerly middleware). The session is a signed httpOnly
 * cookie set by POST /api/auth/login.
 */
const PUBLIC_API = ['/api/auth/login', '/api/auth/logout'];

export async function proxy(req: NextRequest) {
    const { pathname } = req.nextUrl;
    const isApi = pathname === '/api' || pathname.startsWith('/api/');

    if (isApi && PUBLIC_API.includes(pathname)) return NextResponse.next();

    const role = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);

    // Login page: signed-in users go straight to their home page
    if (pathname === '/') {
        if (role && req.nextUrl.searchParams.get('logout') !== 'true') {
            return NextResponse.redirect(new URL(ROLE_HOME[role], req.url));
        }
        return NextResponse.next();
    }

    if (isApi) {
        if (!role) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
        if (!canAccessApi(role, pathname, req.method)) {
            return NextResponse.json({ error: 'Your role does not have access to this resource' }, { status: 403 });
        }
        return NextResponse.next();
    }

    if (!role) return NextResponse.redirect(new URL('/', req.url));
    if (!canAccessPage(role, pathname)) return NextResponse.redirect(new URL(ROLE_HOME[role], req.url));
    return NextResponse.next();
}

export const config = {
    // Everything except Next's static assets and files in /public
    matcher: ['/((?!_next/static|_next/image|favicon\\.ico|favicon\\.svg|logo\\.png|logo\\.svg).*)'],
};
