import { NextRequest, NextResponse } from 'next/server';
import { ROLE_HOME, SESSION_COOKIE, SESSION_MAX_AGE_SECONDS, createSessionToken, isRole } from '@/lib/auth';
import { checkPassword } from '@/lib/passwords';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    const role = body?.role;
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!isRole(role) || !password || !checkPassword(role, password)) {
        return NextResponse.json({ error: 'Incorrect password. Please try again.' }, { status: 401 });
    }

    const token = await createSessionToken(role);
    if (!token) {
        console.error('Login: no SESSION_SECRET or DATABASE_URL set, cannot sign sessions');
        return NextResponse.json({ error: 'Server is not configured for sign-in.' }, { status: 500 });
    }

    const res = NextResponse.json({ success: true, role, home: ROLE_HOME[role] });
    res.cookies.set(SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: SESSION_MAX_AGE_SECONDS,
    });
    return res;
}
