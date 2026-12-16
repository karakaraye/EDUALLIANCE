import { NextRequest, NextResponse } from 'next/server';
import { ROLE_HOME, SESSION_COOKIE, verifySessionToken } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/** The signed-in role, for the UI. Access itself is enforced by src/proxy.ts. */
export async function GET(req: NextRequest) {
    const role = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
    if (!role) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
    return NextResponse.json({ role, home: ROLE_HOME[role] });
}
