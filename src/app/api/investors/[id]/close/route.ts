import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function POST(
    req: NextRequest, 
    context: { params: Promise<{ id: string }> } | { params: { id: string } }
) {
    try {
        const rawParams = await context.params;
        const body = await req.json().catch(() => ({}));
        
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const rawId = rawParams?.id || (context as any)?.params?.id || body?.id || '';
        const id = decodeURIComponent(String(rawId)).trim();
        
        const { refundedAmount, refundDate, closureNotes } = body;

        if (!id) {
            return NextResponse.json({ error: 'Investor ID is required.' }, { status: 400 });
        }

        if (refundedAmount === undefined || isNaN(Number(refundedAmount))) {
            return NextResponse.json({ error: 'Valid refund amount is required.' }, { status: 400 });
        }

        const effectiveRefundDate = refundDate && !isNaN(Date.parse(refundDate))
            ? new Date(refundDate)
            : new Date();

        // Match only on unique identifiers. Matching on name could close the wrong investor.
        const investor = await prisma.investor.findFirst({
            where: {
                OR: [
                    { id: id },
                    { displayId: id }
                ]
            }
        });

        if (!investor) {
            return NextResponse.json({ error: 'Investor record not found in Supabase database' }, { status: 404 });
        }

        // Closing twice would log a second refund expense
        if (investor.status === 'CLOSED') {
            return NextResponse.json({ error: 'This investment is already closed.' }, { status: 409 });
        }

        const investorName = investor.name;
        const displayId = investor.displayId || investor.id.substring(0, 8).toUpperCase();

        let adminUser = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
        if (!adminUser) adminUser = await prisma.user.findFirst();
        if (!adminUser) {
            adminUser = await prisma.user.create({
                data: { name: 'System Admin', email: 'admin@edualliance.com', role: 'ADMIN' }
            });
        }

        // Close the investor and log the refund expense together. The status check
        // in the update makes a concurrent second close fail instead of double-logging.
        const closed = await prisma.$transaction(async (tx) => {
            const result = await tx.investor.updateMany({
                where: { id: investor.id, status: { not: 'CLOSED' } },
                data: {
                    status: 'CLOSED',
                    refundedAmount: Number(refundedAmount),
                    refundDate: effectiveRefundDate,
                    closureNotes: closureNotes || undefined
                }
            });
            if (result.count === 0) return false;

            await tx.expense.create({
                data: {
                    amount: Number(refundedAmount),
                    category: 'Investor Payout',
                    description: `Investment Return & Refund - ${investorName} (${displayId})`,
                    date: effectiveRefundDate,
                    status: 'APPROVED',
                    managerId: adminUser.id
                }
            });
            return true;
        });

        if (!closed) {
            return NextResponse.json({ error: 'This investment is already closed.' }, { status: 409 });
        }

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('Error closing investment in Supabase:', error);
        return NextResponse.json({ error: error?.message || 'Failed to close investment in Supabase' }, { status: 500 });
    }
}
