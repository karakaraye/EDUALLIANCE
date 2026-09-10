import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function POST(
    req: NextRequest, 
    context: { params: Promise<{ id: string }> } | { params: { id: string } }
) {
    try {
        const rawParams = await context.params;
        const body = await req.json().catch(() => ({}));
        
        const rawId = rawParams?.id || (context as any)?.params?.id || body?.id || '';
        const id = decodeURIComponent(String(rawId)).trim();
        
        const { refundedAmount, refundDate, closureNotes, investorName: bodyName, displayId: bodyDisplayId } = body;

        if (refundedAmount === undefined || isNaN(Number(refundedAmount))) {
            return NextResponse.json({ error: 'Valid refund amount is required.' }, { status: 400 });
        }

        const effectiveRefundDate = refundDate && !isNaN(Date.parse(refundDate))
            ? new Date(refundDate)
            : new Date();

        const investor = await prisma.investor.findFirst({
            where: {
                OR: [
                    { id: id },
                    { displayId: id },
                    ...(body.id ? [{ id: body.id }] : []),
                    ...(bodyDisplayId ? [{ displayId: bodyDisplayId }] : []),
                    ...(bodyName ? [{ name: bodyName }] : [])
                ]
            }
        });

        if (!investor) {
            return NextResponse.json({ error: 'Investor record not found in Supabase database' }, { status: 404 });
        }

        const investorName = investor.name;
        const displayId = investor.displayId || investor.id.substring(0, 8).toUpperCase();

        await prisma.investor.update({
            where: { id: investor.id },
            data: {
                status: 'CLOSED',
                refundedAmount: Number(refundedAmount),
                refundDate: effectiveRefundDate,
                closureNotes: closureNotes || undefined
            }
        });

        // Auto-log Expense in Supabase for company records
        let adminUser = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
        if (!adminUser) adminUser = await prisma.user.findFirst();
        if (!adminUser) {
            adminUser = await prisma.user.create({
                data: { name: 'System Admin', email: 'admin@edualliance.com', role: 'ADMIN' }
            });
        }

        await prisma.expense.create({
            data: {
                amount: Number(refundedAmount),
                category: 'Investor Payout',
                description: `Investment Return & Refund - ${investorName} (${displayId})`,
                date: effectiveRefundDate,
                status: 'APPROVED',
                managerId: adminUser.id
            }
        });

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('Error closing investment in Supabase:', error);
        return NextResponse.json({ error: error?.message || 'Failed to close investment in Supabase' }, { status: 500 });
    }
}
