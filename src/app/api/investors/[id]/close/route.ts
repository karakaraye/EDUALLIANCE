import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { memoryInvestorsStore, memoryExpensesStore, isRealDatabaseConfigured, saveAllToDisk } from '@/lib/store';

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

        let investorName = bodyName || 'Investor';
        let displayId = bodyDisplayId || id;
        let dbUpdated = false;

        if (isRealDatabaseConfigured()) {
            try {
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

                if (investor) {
                    investorName = investor.name;
                    displayId = investor.displayId || investor.id.substring(0, 8).toUpperCase();

                    try {
                        await prisma.investor.update({
                            where: { id: investor.id },
                            data: {
                                status: 'CLOSED',
                                refundedAmount: Number(refundedAmount),
                                refundDate: effectiveRefundDate,
                                closureNotes: closureNotes || undefined
                            }
                        });
                    } catch (schemaErr) {
                        await prisma.investor.update({
                            where: { id: investor.id },
                            data: { status: 'CLOSED' }
                        }).catch(() => {});
                    }

                    // Auto-log Expense for company records
                    let adminUser = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
                    if (!adminUser) adminUser = await prisma.user.findFirst();
                    if (!adminUser) {
                        adminUser = await prisma.user.create({
                            data: { name: 'System Admin', email: 'admin@edualliance.test', role: 'ADMIN' }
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
                    }).catch(e => console.error('Expense auto-creation error:', e));

                    dbUpdated = true;
                }
            } catch (dbErr) {
                console.error("Prisma POST /api/investors/[id]/close error, checking memory store:", dbErr);
            }
        }

        // Search memory store
        const searchTerms = [id, body.id, bodyDisplayId].filter(Boolean).map(s => String(s).toLowerCase().trim());
        
        let inv = memoryInvestorsStore.find(i => 
            searchTerms.includes(String(i.id).toLowerCase().trim()) ||
            (i.displayId && searchTerms.includes(String(i.displayId).toLowerCase().trim())) ||
            (bodyName && i.name && i.name.toLowerCase().trim() === bodyName.toLowerCase().trim())
        );

        if (!inv && memoryInvestorsStore.length > 0 && id) {
            inv = memoryInvestorsStore.find(i => 
                String(i.id).includes(id) || 
                (i.displayId && String(i.displayId).includes(id)) ||
                (i.name && String(i.name).toLowerCase().includes(id.toLowerCase()))
            );
        }

        if (inv) {
            inv.status = 'CLOSED';
            inv.refundedAmount = Number(refundedAmount);
            inv.refundDate = effectiveRefundDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            inv.closureNotes = closureNotes || '';
            
            // Also log to memory expenses
            const expDisplayId = `EXP-${Date.now().toString().slice(-4)}`;
            memoryExpensesStore.unshift({
                id: expDisplayId,
                rawId: `exp-inv-${Date.now()}`,
                desc: `Investment Return & Refund - ${inv.name} (${inv.displayId || id})`,
                category: 'Investor Payout',
                date: effectiveRefundDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
                amount: Number(refundedAmount),
                status: 'APPROVED',
                managerName: 'Admin',
                rawDate: effectiveRefundDate.toISOString(),
                receiptUrl: null
            });

            saveAllToDisk();
            return NextResponse.json({ success: true, investor: inv });
        }

        if (dbUpdated) {
            saveAllToDisk();
            return NextResponse.json({ success: true });
        }

        return NextResponse.json({ error: 'Investor record not found' }, { status: 404 });
    } catch (error: any) {
        console.error('Error closing investment:', error);
        return NextResponse.json({ error: error?.message || 'Internal Server Error' }, { status: 500 });
    }
}
