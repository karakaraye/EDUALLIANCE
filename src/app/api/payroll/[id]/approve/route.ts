import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id: periodId } = await params;

        // Fetch the period with salaries
        const period = await prisma.payrollPeriod.findUnique({
            where: { id: periodId },
            include: { salaries: true }
        });

        if (!period) {
            return NextResponse.json({ error: 'Payroll batch not found in Supabase' }, { status: 404 });
        }

        // Calculate total amount to log into Ledger
        const totalNet = period.salaries.reduce((sum, s) => sum + s.netAmount, 0);

        // Update all salaries to PAID
        await prisma.salary.updateMany({
            where: { periodId: period.id },
            data: { status: 'PAID' }
        });

        // Insert Expense into Ledger
        await prisma.ledger.create({
            data: {
                type: 'EXPENSE',
                referenceId: period.id,
                amount: totalNet,
                description: `Monthly Payroll - ${new Date(period.endDate).toLocaleDateString('default', { month: 'short', year: 'numeric' })}`
            }
        }).catch(err => console.error('Failed to log payroll ledger expense:', err));

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('Approve Payroll Error:', error);
        return NextResponse.json({ error: error?.message || 'Failed to approve payroll in Supabase' }, { status: 500 });
    }
}
