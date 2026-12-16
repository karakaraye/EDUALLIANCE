import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { isPayrollExpenseFor, payrollMonthLabel } from '@/lib/payroll-expense';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
    try {
        const expenses = await prisma.expense.findMany({
            include: { manager: true },
            orderBy: { date: 'desc' }
        });

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const formatted: any[] = expenses.map(exp => ({
            id: exp.id.substring(0, 8).toUpperCase(),
            rawId: exp.id,
            desc: exp.description,
            category: exp.category,
            date: new Date(exp.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }),
            amount: exp.amount,
            status: exp.status,
            managerName: exp.manager?.name || 'Unknown',
            rawDate: exp.date,
            receiptUrl: exp.receiptUrl
        }));

        // Fetch payroll periods directly from Supabase
        try {
            const periods = await prisma.payrollPeriod.findMany({
                include: { salaries: true },
                orderBy: { startDate: 'desc' }
            });

            periods.forEach(p => {
                const dateStr = payrollMonthLabel(p.endDate);
                const descStr = `Monthly Payroll Batch - ${dateStr}`;
                const totalNet = p.salaries.reduce((sum, s) => sum + s.netAmount, 0);
                const status = p.salaries[0]?.status === 'PAID' ? 'APPROVED' : 'PENDING';

                // Skip batches whose Payroll expense is already listed (matched by period id)
                const alreadyLogged = formatted.some(e =>
                    e.rawId === `pay-exp-${p.id}` ||
                    (e.category === 'Payroll' && isPayrollExpenseFor(String(e.desc), p.id, p.endDate))
                );
                if (!alreadyLogged) {
                    formatted.unshift({
                        id: p.id.substring(0, 8).toUpperCase(),
                        rawId: `pay-exp-${p.id}`,
                        desc: descStr,
                        category: 'Payroll',
                        date: dateStr,
                        amount: totalNet,
                        status: status,
                        managerName: 'HR & Finance',
                        rawDate: p.endDate,
                        receiptUrl: null
                    });
                }
            });
        } catch (payrollErr) {
            console.error("Failed to fetch payroll periods into expenses:", payrollErr);
        }

        return NextResponse.json(formatted);
    } catch (error: any) {
        console.error('GET /api/expenses error:', error);
        return NextResponse.json({ error: error?.message || 'Failed to fetch expenses from database' }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { amount, category, description, date, managerId, receiptUrl } = body;

        let validManagerId = managerId;
        if (validManagerId) {
            const mgr = await prisma.user.findUnique({ where: { id: String(validManagerId) } });
            if (!mgr) validManagerId = null;
        }

        if (!validManagerId) {
            let adminUser = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
            if (!adminUser) adminUser = await prisma.user.findFirst();
            if (!adminUser) {
                adminUser = await prisma.user.create({
                    data: { name: 'System Admin', email: 'admin@edualliance.com', role: 'ADMIN' }
                });
            }
            validManagerId = adminUser.id;
        }

        const expense = await prisma.expense.create({
            data: {
                amount: Number(amount),
                category: String(category || 'General'),
                description: String(description || 'Expense'),
                date: date ? new Date(date) : new Date(),
                managerId: String(validManagerId),
                receiptUrl: receiptUrl ? String(receiptUrl) : null,
                status: 'APPROVED'
            }
        });

        return NextResponse.json({ success: true, expenseId: expense.id });
    } catch (error: any) {
        console.error('POST /api/expenses error:', error);
        return NextResponse.json({ error: error?.message || 'Failed to save expense to Supabase' }, { status: 500 });
    }
}

export async function PUT(req: NextRequest) {
    try {
        const body = await req.json();
        const { id, amount, category, description, date, status, receiptUrl } = body;

        if (!id) {
            return NextResponse.json({ error: 'Expense ID is required' }, { status: 400 });
        }

        await prisma.expense.update({
            where: { id },
            data: {
                amount: amount !== undefined ? Number(amount) : undefined,
                category: category || undefined,
                description: description || undefined,
                date: date ? new Date(date) : undefined,
                status: status || undefined,
                receiptUrl: receiptUrl !== undefined ? receiptUrl : undefined
            }
        });

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('PUT /api/expenses error:', error);
        return NextResponse.json({ error: error?.message || 'Failed to update expense in Supabase' }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest) {
    try {
        const url = new URL(req.url);
        const id = url.searchParams.get('id');

        if (!id) return NextResponse.json({ error: 'Missing ID' }, { status: 400 });

        await prisma.expense.delete({ where: { id } });

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('DELETE /api/expenses error:', error);
        return NextResponse.json({ error: error?.message || 'Failed to delete expense from Supabase' }, { status: 500 });
    }
}
