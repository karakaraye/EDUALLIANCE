import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { round2 } from '@/utils/payroll-utils';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;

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

        if (!period) {
            return NextResponse.json({ error: 'Payroll batch not found in Supabase database' }, { status: 404 });
        }

        const details = period.salaries.map(s => {
            let allowancesObj: any = { housing: 0, transport: 0, lunch: 0, wardrobe: 0, education: 0 };
            if (s.employee?.allowances) {
                try {
                    const parsed = typeof s.employee.allowances === 'string'
                        ? JSON.parse(s.employee.allowances)
                        : s.employee.allowances;
                    if (typeof parsed === 'object' && parsed !== null) {
                        allowancesObj = { ...allowancesObj, ...parsed };
                    }
                } catch {
                    allowancesObj = { housing: 0, transport: 0, lunch: 0, wardrobe: 0, education: 0 };
                }
            } else if (s.allowances > 0) {
                allowancesObj = { housing: s.allowances, transport: 0, lunch: 0, wardrobe: 0, education: 0 };
            }

            let bankName = 'Bank';
            let accountNumber = 'N/A';
            if (s.employee?.bankDetails) {
                if (s.employee.bankDetails.includes(' - ')) {
                    const parts = s.employee.bankDetails.split(' - ');
                    bankName = parts[0]?.trim() || 'Bank';
                    accountNumber = parts[1]?.trim() || 'N/A';
                } else {
                    bankName = s.employee.bankDetails;
                }
            }

            const pension = round2(s.deductions > 0 ? (s.basicSalary * 0.08) : 0);
            const paye = round2(Math.max(0, s.deductions - pension));

            return {
                employeeId: s.employeeId,
                employeeName: s.employee?.name || 'Employee',
                bankName,
                accountNumber,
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
    } catch (error: any) {
        console.error('GET /api/payroll/[id] error:', error);
        return NextResponse.json({ error: error?.message || 'Failed to fetch payroll from database' }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;

        // Delete salaries associated with the period
        await prisma.salary.deleteMany({
            where: { periodId: id }
        });

        // Delete period
        await prisma.payrollPeriod.delete({
            where: { id }
        });

        // Also delete related expense if created
        await prisma.expense.deleteMany({
            where: {
                category: 'Payroll',
                description: { contains: id }
            }
        }).catch(() => { });

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('DELETE /api/payroll/[id] error:', error);
        return NextResponse.json({ error: error?.message || 'Failed to delete payroll from Supabase' }, { status: 500 });
    }
}
