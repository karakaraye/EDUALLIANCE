import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { memoryPayrollStore, saveAllToDisk } from '@/lib/store';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id: periodId } = await params;

        if (process.env.DATABASE_URL) {
            try {
                // Fetch the period with salaries
                const period = await prisma.payrollPeriod.findUnique({
                    where: { id: periodId },
                    include: { salaries: true }
                });

                if (period) {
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
                }
            } catch (dbErr) {
                console.error("Prisma PATCH approve error, falling back to memory store:", dbErr);
            }
        }

        // Memory Store Update
        const run = memoryPayrollStore.find(p => p.id === periodId);
        if (run) {
            run.status = 'PAID';
            if (Array.isArray(run.details)) {
                run.details.forEach((d: any) => d.status = 'PAID');
            }
        }
        saveAllToDisk();

        return NextResponse.json({ success: true, run });
    } catch (error) {
        console.error('Approve Payroll Error:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}


