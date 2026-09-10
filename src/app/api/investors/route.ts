import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
    try {
        const investors = await prisma.investor.findMany({
            orderBy: { dateInvested: 'desc' }
        });

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const formatted: any[] = investors.map(inv => ({
            id: inv.id,
            displayId: inv.displayId || `INV-${inv.id.substring(0, 5).toUpperCase()}`,
            name: inv.name,
            address: inv.address,
            phone: inv.phone,
            bankName: inv.bankName || null,
            accountNumber: inv.accountNumber || null,
            amountInvested: inv.amountInvested,
            interestRate: inv.interestRate,
            tenorMonths: inv.tenorMonths,
            dateInvested: new Date(inv.dateInvested).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }),
            rawDate: inv.dateInvested,
            status: inv.status,
            refundedAmount: inv.refundedAmount || null,
            refundDate: inv.refundDate ? new Date(inv.refundDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : null,
            closureNotes: inv.closureNotes || null,
            payouts: [],
            totalPaid: 0
        }));

        return NextResponse.json(formatted);
    } catch (error: any) {
        console.error('GET /api/investors error:', error);
        return NextResponse.json({ error: error?.message || 'Failed to fetch investors from database' }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { name, amountInvested, interestRate, dateInvested, address, phone, bankName, accountNumber, tenorMonths, displayId } = body;

        if (!name) {
            return NextResponse.json({ error: 'Investor name is required' }, { status: 400 });
        }

        const effectiveDate = dateInvested && !isNaN(Date.parse(dateInvested)) ? new Date(dateInvested) : new Date();
        const cleanDisplayId = displayId ? String(displayId).trim() : `INV-${Math.floor(Math.random() * 9000 + 1000)}`;

        const investor = await prisma.investor.create({
            data: {
                name: String(name),
                amountInvested: Number(amountInvested),
                interestRate: Number(interestRate),
                dateInvested: effectiveDate,
                address: address || undefined,
                phone: phone || undefined,
                bankName: bankName || undefined,
                accountNumber: accountNumber || undefined,
                tenorMonths: tenorMonths ? Number(tenorMonths) : 12,
                displayId: cleanDisplayId,
                status: 'ACTIVE'
            }
        });

        return NextResponse.json({ success: true, investorId: investor.id });
    } catch (error: any) {
        console.error('POST /api/investors error:', error);
        if (error?.code === 'P2002') {
            return NextResponse.json({ error: 'An investor with this display ID already exists.' }, { status: 400 });
        }
        return NextResponse.json({ error: error?.message || 'Failed to create investor record in Supabase' }, { status: 500 });
    }
}

export async function PUT(req: NextRequest) {
    try {
        const body = await req.json();
        const { id, name, amountInvested, interestRate, dateInvested, status, address, phone, bankName, accountNumber, tenorMonths, displayId, refundedAmount, refundDate, closureNotes } = body;

        if (!id) {
            return NextResponse.json({ error: 'Investor ID is required' }, { status: 400 });
        }

        const effectiveDate = dateInvested && !isNaN(Date.parse(dateInvested)) ? new Date(dateInvested) : undefined;
        const effectiveRefundDate = refundDate && !isNaN(Date.parse(refundDate)) ? new Date(refundDate) : undefined;

        await prisma.investor.update({
            where: { id },
            data: {
                name: name ? String(name) : undefined,
                amountInvested: amountInvested !== undefined ? Number(amountInvested) : undefined,
                interestRate: interestRate !== undefined ? Number(interestRate) : undefined,
                dateInvested: effectiveDate,
                address: address !== undefined ? address : undefined,
                phone: phone !== undefined ? phone : undefined,
                bankName: bankName !== undefined ? bankName : undefined,
                accountNumber: accountNumber !== undefined ? accountNumber : undefined,
                tenorMonths: tenorMonths !== undefined ? Number(tenorMonths) : undefined,
                displayId: displayId !== undefined ? displayId : undefined,
                status: status || undefined,
                refundedAmount: refundedAmount !== undefined ? Number(refundedAmount) : undefined,
                refundDate: effectiveRefundDate,
                closureNotes: closureNotes !== undefined ? closureNotes : undefined
            }
        });

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('PUT /api/investors error:', error);
        return NextResponse.json({ error: error?.message || 'Failed to update investor in Supabase' }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest) {
    try {
        const url = new URL(req.url);
        const id = url.searchParams.get('id');

        if (!id) return NextResponse.json({ error: 'Missing ID' }, { status: 400 });

        await prisma.investor.delete({ where: { id } });

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('DELETE /api/investors error:', error);
        return NextResponse.json({ error: error?.message || 'Failed to delete investor from Supabase' }, { status: 500 });
    }
}
