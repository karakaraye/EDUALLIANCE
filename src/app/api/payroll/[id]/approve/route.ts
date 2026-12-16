import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { findPayrollExpense, payrollMonthLabel } from '@/lib/payroll-expense';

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

        // Approving twice must not write a second Ledger row
        if (period.salaries.length > 0 && period.salaries.every(s => s.status === 'PAID')) {
            return NextResponse.json({ success: true, alreadyApproved: true });
        }

        // Calculate total amount to log into Ledger
        const totalNet = period.salaries.reduce((sum, s) => sum + s.netAmount, 0);
        const linkedExpense = await findPayrollExpense(prisma, period.id, period.endDate);

        // Mark salaries PAID, approve the batch's expense and log the Ledger row together
        await prisma.$transaction([
            prisma.salary.updateMany({
                where: { periodId: period.id },
                data: { status: 'PAID' }
            }),
            ...(linkedExpense ? [prisma.expense.update({
                where: { id: linkedExpense.id },
                data: { status: 'APPROVED' }
            })] : []),
            prisma.ledger.create({
                data: {
                    type: 'EXPENSE',
                    referenceId: period.id,
                    amount: totalNet,
                    description: `Monthly Payroll - ${payrollMonthLabel(period.endDate)}`
                }
            })
        ]);

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('Approve Payroll Error:', error);
        return NextResponse.json({ error: error?.message || 'Failed to approve payroll in Supabase' }, { status: 500 });
    }
}
