import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { memoryPayrollStore } from '../route';
import { round2 } from '@/utils/payroll-utils';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;

        if (process.env.DATABASE_URL) {
            try {
                const period = await prisma.payrollPeriod.findUnique({
                    where: { id },
                    include: {
                        salaries: {
                            include: {
                                employee: true
                            }
                        }
                    }
                });

                if (period) {
                    const details = period.salaries.map(s => {
                        let allowancesObj = {};
                        if (s.employee?.allowances) {
                            try {
                                allowancesObj = typeof s.employee.allowances === 'string' 
                                    ? JSON.parse(s.employee.allowances) 
                                    : s.employee.allowances;
                            } catch (e) {
                                allowancesObj = {};
                            }
                        }

                        const pension = round2(s.basicSalary * 0.08);
                        const paye = round2(Math.max(0, s.deductions - pension));

                        return {
                            employeeId: s.employeeId,
                            employeeName: s.employee?.name || 'Employee',
                            bankName: s.employee?.bankDetails ? (s.employee.bankDetails.split('-')[0]?.trim() || 'Bank') : 'N/A',
                            accountNumber: s.employee?.bankDetails ? (s.employee.bankDetails.split('-')[1]?.trim() || 'N/A') : 'N/A',
                            baseSalary: s.basicSalary,
                            allowancesList: allowancesObj,
                            breakdown: {
                                gross: s.grossAmount,
                                net: s.netAmount,
                                pension: pension,
                                paye: paye,
                                totalDeductions: s.deductions
                            }
                        };
                    });

                    const totalAmount = period.salaries.reduce((sum, s) => sum + s.netAmount, 0);

                    return NextResponse.json({
                        id: period.id,
                        date: new Date(period.endDate).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }),
                        month: new Date(period.endDate).toISOString().slice(0, 7),
                        employees: period.salaries.length,
                        amount: totalAmount,
                        status: period.salaries[0]?.status || 'PENDING',
                        details
                    });
                }
            } catch (dbErr) {
                console.error("GET /api/payroll/[id] DB error, falling back to memory store:", dbErr);
            }
        }

        const run = memoryPayrollStore.find(p => p.id === id);
        if (run) {
            return NextResponse.json(run);
        }

        return NextResponse.json({ error: 'Payroll batch not found' }, { status: 404 });
    } catch (error: any) {
        console.error('GET /api/payroll/[id] error:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;

        if (process.env.DATABASE_URL) {
            try {
                // Delete salaries associated with the period
                await prisma.salary.deleteMany({
                    where: { periodId: id }
                });

                // Delete period
                await prisma.payrollPeriod.delete({
                    where: { id }
                }).catch(e => console.log('Period deletion note:', e?.message));

                // Also delete related expense if created
                await prisma.expense.deleteMany({
                    where: {
                        category: 'Payroll',
                        description: { contains: id }
                    }
                }).catch(() => {});
            } catch (dbErr) {
                console.error("DELETE /api/payroll/[id] DB error:", dbErr);
            }
        }

        // Memory store deletion
        const idx = memoryPayrollStore.findIndex(p => p.id === id);
        if (idx !== -1) {
            memoryPayrollStore.splice(idx, 1);
        }

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('DELETE /api/payroll/[id] error:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
