import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function PATCH(
    req: NextRequest,
    context: { params: Promise<{ id: string }> } | { params: { id: string } }
) {
    try {
        const body = await req.json();
        const { status } = body;

        const params = await context.params;
        const id = params.id;

        if (!status || !['APPROVED', 'REJECTED'].includes(status)) {
            return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
        }

        const expense = await prisma.expense.update({
            where: { id },
            data: { status }
        });

        return NextResponse.json({ success: true, expenseId: expense.id });
    } catch (error: any) {
        console.error('PATCH /api/expenses/[id]/status error:', error);
        return NextResponse.json({ error: error?.message || 'Failed to update expense status in Supabase' }, { status: 500 });
    }
}
