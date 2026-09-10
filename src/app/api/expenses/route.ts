import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { memoryPayrollStore, memoryExpensesStore, isRealDatabaseConfigured, saveAllToDisk } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export { memoryExpensesStore };

export async function GET() {
    try {
        if (isRealDatabaseConfigured()) {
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

                // Fetch payroll periods and include as Payroll Expenses if not already logged
                try {
                    const periods = await prisma.payrollPeriod.findMany({
                        include: { salaries: true },
                        orderBy: { startDate: 'desc' }
                    });

                    periods.forEach(p => {
                        const dateStr = new Date(p.endDate).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
                        const descStr = `Monthly Payroll Batch - ${dateStr}`;
                        const totalNet = p.salaries.reduce((sum, s) => sum + s.netAmount, 0);
                        const status = p.salaries[0]?.status === 'PAID' ? 'APPROVED' : 'PENDING';

                        const alreadyLogged = formatted.some(e => e.desc === descStr || e.rawId === `pay-exp-${p.id}`);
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

                memoryExpensesStore.length = 0;
                memoryExpensesStore.push(...formatted);
                saveAllToDisk();

                return NextResponse.json(formatted);
            } catch (dbErr) {
                console.error("Prisma GET /api/expenses error, using disk fallback:", dbErr);
            }
        }

        // In-Memory / Local file Fallback Mode: Merge memory Payroll runs into expenses
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const payrollAsExpenses = memoryPayrollStore.map((p: any) => ({
            id: p.id.substring(0, 8).toUpperCase(),
            rawId: `pay-exp-${p.id}`,
            desc: `Monthly Payroll Batch - ${p.date}`,
            category: 'Payroll',
            date: p.date,
            amount: p.amount,
            status: p.status === 'PAID' ? 'APPROVED' : 'PENDING',
            managerName: 'HR & Finance',
            rawDate: new Date().toISOString(),
            receiptUrl: null
        }));

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const merged = [...memoryExpensesStore];
        payrollAsExpenses.forEach(pExp => {
            if (!merged.some(e => e.rawId === pExp.rawId || e.desc === pExp.desc)) {
                merged.unshift(pExp);
            }
        });

        return NextResponse.json(merged);
    } catch (error) {
        console.error('GET /api/expenses error:', error);
        return NextResponse.json(memoryExpensesStore);
    }
}

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { amount, category, description, date, managerId, receiptUrl } = body;

        let expenseId = `exp-${Date.now()}`;
        const expDisplayId = `EXP-${Date.now().toString().slice(-4)}`;

        if (process.env.DATABASE_URL) {
            try {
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
                            data: { name: 'System Admin', email: 'admin@edualliance.test', role: 'ADMIN' }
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
                expenseId = expense.id;
            } catch (dbErr) {
                console.error("Prisma POST /api/expenses error:", dbErr);
            }
        }

        const newExp = {
            id: expDisplayId,
            rawId: expenseId,
            desc: description || 'Expense',
            category: category || 'Other',
            date: date ? new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Today',
            amount: Number(amount),
            status: 'APPROVED',
            managerName: 'Admin',
            rawDate: date || new Date().toISOString(),
            receiptUrl: receiptUrl || null
        };

        memoryExpensesStore.unshift(newExp);
        saveAllToDisk();

        return NextResponse.json({ success: true, expenseId });
    } catch (error: any) {
        console.error('POST /api/expenses error:', error);
        return NextResponse.json({ error: error?.message || 'Internal Server Error' }, { status: 500 });
    }
}

export async function PUT(req: NextRequest) {
    try {
        const body = await req.json();
        const { id, amount, category, description, date, status, receiptUrl } = body;

        if (process.env.DATABASE_URL) {
            try {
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
            } catch (dbErr) {
                console.error("Prisma PUT /api/expenses error, updating memory fallback:", dbErr);
            }
        }

        // Persistent file store update
        const exp = memoryExpensesStore.find(e => e.rawId === id || e.id === id);
        if (exp) {
            if (amount !== undefined) exp.amount = Number(amount);
            if (category) exp.category = category;
            if (description) exp.desc = description;
            if (status) exp.status = status;
            if (receiptUrl !== undefined) exp.receiptUrl = receiptUrl;
        }
        saveAllToDisk();

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('PUT /api/expenses error:', error);
        return NextResponse.json({ error: error?.message || 'Internal Server Error' }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest) {
    try {
        const url = new URL(req.url);
        const id = url.searchParams.get('id');

        if (!id) return NextResponse.json({ error: 'Missing ID' }, { status: 400 });

        if (process.env.DATABASE_URL) {
            try {
                await prisma.expense.delete({ where: { id } }).catch(() => { });
            } catch (dbErr) {
                console.error("Prisma DELETE /api/expenses error:", dbErr);
            }
        }

        const filteredExp = memoryExpensesStore.filter(e => e.rawId !== id && e.id !== id);
        memoryExpensesStore.length = 0;
        memoryExpensesStore.push(...filteredExp);
        saveAllToDisk();

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('DELETE /api/expenses error:', error);
        return NextResponse.json({ error: error?.message || 'Internal Server Error' }, { status: 500 });
    }
}


