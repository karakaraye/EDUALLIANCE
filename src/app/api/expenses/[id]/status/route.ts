import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { memoryExpensesStore, isRealDatabaseConfigured, saveAllToDisk } from '@/lib/store';

export async function PATCH(
    req: NextRequest,
    context: { params: Promise<{ id: string }> } | { params: { id: string } }
) {
    try {
        const body = await req.json();
        const { status } = body;

        // Extract params whether it's a promise or direct object in Next.js 15+
        const params = await context.params;
        const id = params.id;

        if (!status || !['APPROVED', 'REJECTED'].includes(status)) {
            return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
        }

        let updated = false;

        if (isRealDatabaseConfigured()) {
            try {
                const expense = await prisma.expense.update({
                    where: { id },
                    data: { status }
                });
                if (expense) updated = true;
            } catch (dbErr) {
                console.error('Prisma PATCH /api/expenses/[id]/status error, falling back to memory store:', dbErr);
            }
        }

        const exp = memoryExpensesStore.find(e => e.rawId === id || e.id === id || e.id === id.toUpperCase());
        if (exp) {
            exp.status = status;
            saveAllToDisk();
            return NextResponse.json({ success: true, expenseId: exp.rawId || exp.id });
        }

        if (updated) {
            saveAllToDisk();
            return NextResponse.json({ success: true, expenseId: id });
        }

        return NextResponse.json({ success: true, expenseId: id });
    } catch (error: any) {
        console.error('PATCH /api/expenses/[id]/status error:', error);
        return NextResponse.json({ error: error?.message || 'Internal Server Error' }, { status: 500 });
    }
}

