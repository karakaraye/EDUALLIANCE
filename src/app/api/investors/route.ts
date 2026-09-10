import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { memoryInvestorsStore, isRealDatabaseConfigured } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export { memoryInvestorsStore };

export async function GET() {
    try {
        if (!isRealDatabaseConfigured()) {
            return NextResponse.json(memoryInvestorsStore);
        }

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
    } catch (error) {
        console.error('GET /api/investors error:', error);
        return NextResponse.json(memoryInvestorsStore);
    }
}

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { name, amountInvested, interestRate, dateInvested, address, phone, bankName, accountNumber, tenorMonths, displayId } = body;

        const effectiveDate = dateInvested && !isNaN(Date.parse(dateInvested)) ? new Date(dateInvested) : new Date();

        if (process.env.DATABASE_URL) {
            try {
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
                        displayId: displayId || undefined,
                        status: 'ACTIVE'
                    }
                });

                return NextResponse.json({ success: true, investorId: investor.id });
            } catch (dbErr) {
                console.error("Prisma POST /api/investors error, using memory fallback:", dbErr);
            }
        }

        // Memory Store Fallback
        const newId = `inv-${Date.now()}`;
        const formattedDate = effectiveDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        const newInv = {
            id: newId,
            displayId: displayId || `INV-${Date.now().toString().slice(-4)}`,
            name: String(name),
            amountInvested: Number(amountInvested),
            interestRate: Number(interestRate),
            tenorMonths: tenorMonths ? Number(tenorMonths) : 12,
            dateInvested: formattedDate,
            rawDate: effectiveDate.toISOString(),
            status: 'ACTIVE',
            phone: phone || '',
            address: address || '',
            bankName: bankName || '',
            accountNumber: accountNumber || '',
            payouts: [],
            totalPaid: 0
        };

        memoryInvestorsStore.unshift(newInv);
        return NextResponse.json({ success: true, investorId: newId });
    } catch (error) {
        console.error('POST /api/investors error:', error);
        return NextResponse.json({ error: 'Failed to create investor record' }, { status: 500 });
    }
}

export async function PUT(req: NextRequest) {
    try {
        const body = await req.json();
        const { id, name, amountInvested, interestRate, dateInvested, status, address, phone, bankName, accountNumber, tenorMonths, displayId } = body;

        const effectiveDate = dateInvested && !isNaN(Date.parse(dateInvested)) ? new Date(dateInvested) : undefined;

        if (process.env.DATABASE_URL) {
            try {
                const updated = await prisma.investor.update({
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
                        status: status || undefined
                    }
                });

                return NextResponse.json({ success: true, investor: updated });
            } catch (dbErr) {
                console.error("Prisma PUT /api/investors error, using memory fallback:", dbErr);
            }
        }

        // Memory Fallback
        const inv = memoryInvestorsStore.find(i => i.id === id || i.displayId === id || (i.id && String(i.id).toLowerCase() === String(id).toLowerCase()));
        if (inv) {
            if (name) inv.name = String(name);
            if (amountInvested !== undefined) inv.amountInvested = Number(amountInvested);
            if (interestRate !== undefined) inv.interestRate = Number(interestRate);
            if (effectiveDate) {
                inv.rawDate = effectiveDate.toISOString();
                inv.dateInvested = effectiveDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            }
            if (address !== undefined) inv.address = address;
            if (phone !== undefined) inv.phone = phone;
            if (bankName !== undefined) inv.bankName = bankName;
            if (accountNumber !== undefined) inv.accountNumber = accountNumber;
            if (tenorMonths !== undefined) inv.tenorMonths = Number(tenorMonths);
            if (displayId !== undefined) inv.displayId = displayId;
            if (status) inv.status = status;
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('PUT /api/investors error:', error);
        return NextResponse.json({ error: 'Failed to update investor record' }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest) {
    try {
        const url = new URL(req.url);
        const id = url.searchParams.get('id');

        if (!id) return NextResponse.json({ error: 'Missing ID' }, { status: 400 });

        if (process.env.DATABASE_URL) {
            try {
                await prisma.investor.delete({ where: { id } }).catch(() => { });
            } catch (dbErr) {
                console.error("Prisma DELETE /api/investors error:", dbErr);
            }
        }

        const filteredInv = memoryInvestorsStore.filter(i => i.id !== id);
        memoryInvestorsStore.length = 0;
        memoryInvestorsStore.push(...filteredInv);

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('DELETE /api/investors error:', error);
        return NextResponse.json({ error: 'Failed to delete investor record' }, { status: 500 });
    }
}
