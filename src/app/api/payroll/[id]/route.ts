import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { round2 } from '@/utils/payroll-utils';
import { findPayrollExpense, payrollExpenseDescription } from '@/lib/payroll-expense';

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
                salaryId: s.id,
                employeeId: s.employeeId,
                employeeName: s.employee?.name || 'Employee',
                bankName,
                accountNumber,
                baseSalary: s.basicSalary,
                allowancesList: allowancesObj,
                pensionAmount: pension,
                payeAmount: paye,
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
        const pStart = new Date(period.startDate);
        const monthStr = `${pStart.getUTCFullYear()}-${String(pStart.getUTCMonth() + 1).padStart(2, '0')}`;

        return NextResponse.json({
            id: period.id,
            date: new Date(period.endDate).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }),
            month: monthStr,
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

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;
        const body = await req.json();
        const { employees, month } = body;

        if (!Array.isArray(employees) || employees.length === 0) {
            return NextResponse.json({ error: 'Please add at least one employee to the roster.' }, { status: 400 });
        }

        if (!month) {
            return NextResponse.json({ error: 'Payroll month is required.' }, { status: 400 });
        }

        const period = await prisma.payrollPeriod.findUnique({
            where: { id },
            include: { salaries: true }
        });

        if (!period) {
            return NextResponse.json({ error: 'Payroll batch not found in Supabase database' }, { status: 404 });
        }

        const [year, m] = month.split('-');
        const y = parseInt(year);
        const mon = parseInt(m);
        const startOfMonth = new Date(Date.UTC(y, mon - 1, 1));
        const endOfMonth = new Date(Date.UTC(y, mon, 0, 23, 59, 59, 999));

        const totalNet = round2(employees.reduce((sum: number, emp: any) => sum + (Number(emp.breakdown?.net) || 0), 0));

        // 1. Ensure all referenced users exist and profiles are updated
        for (const emp of employees) {
            const empId = String(emp.employeeId || '');
            const allowancesList = emp.allowancesList || {};
            const bankName = String(emp.bankName || '').trim();
            const accountNumber = String(emp.accountNumber || '').trim();
            const bankDetailsStr = bankName || accountNumber ? `${bankName} - ${accountNumber}` : null;
            const basicSalary = round2(Number(emp.baseSalary) || 0);

            if (empId) {
                const existingUser = await prisma.user.findUnique({ where: { id: empId } });
                if (!existingUser) {
                    const empName = String(emp.employeeName || 'Employee');
                    const dummyEmail = `${empName.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}-${Date.now()}@edualliance.com`;
                    await prisma.user.create({
                        data: {
                            id: empId,
                            name: empName,
                            email: dummyEmail,
                            role: 'EMPLOYEE',
                            basicSalary: basicSalary,
                            allowances: allowancesList,
                            bankDetails: bankDetailsStr
                        }
                    });
                } else {
                    await prisma.user.update({
                        where: { id: empId },
                        data: {
                            basicSalary: basicSalary,
                            allowances: allowancesList,
                            bankDetails: bankDetailsStr || existingUser.bankDetails
                        }
                    });
                }
            }
        }

        // 2. Prepare salary data
        const currentStatus = period.salaries[0]?.status || 'PENDING';
        const salaryData = employees.map((emp: any) => {
            const allowancesTotal = round2(Number(Object.values(emp.allowancesList || {}).reduce((a: any, b: any) => Number(a) + Number(b), 0)));
            return {
                periodId: id,
                employeeId: String(emp.employeeId),
                basicSalary: round2(Number(emp.baseSalary) || 0),
                allowances: round2(Number(allowancesTotal) || 0),
                grossAmount: round2(Number(emp.breakdown?.gross) || 0),
                deductions: round2(Number(emp.breakdown?.totalDeductions) || 0),
                netAmount: round2(Number(emp.breakdown?.net) || 0),
                status: currentStatus
            };
        });

        // 3. Atomically update period dates, delete old salaries, and insert updated salaries
        await prisma.$transaction([
            prisma.payrollPeriod.update({
                where: { id },
                data: {
                    startDate: startOfMonth,
                    endDate: endOfMonth
                }
            }),
            prisma.salary.deleteMany({
                where: { periodId: id }
            }),
            prisma.salary.createMany({
                data: salaryData
            })
        ]);

        // 4. Update the expense linked to this batch (matched by period id, never by date range)
        const existingExpense = await findPayrollExpense(prisma, id, period.endDate);

        if (existingExpense) {
            await prisma.expense.update({
                where: { id: existingExpense.id },
                data: {
                    amount: totalNet,
                    date: endOfMonth,
                    description: payrollExpenseDescription(id, endOfMonth)
                }
            }).catch(err => console.error("Failed to update expense record for payroll:", err));
        }

        return NextResponse.json({ success: true, periodId: id });
    } catch (error: any) {
        console.error('PUT /api/payroll/[id] error:', error);
        return NextResponse.json({ error: error?.message || 'Failed to update payroll in Supabase' }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;

        const period = await prisma.payrollPeriod.findUnique({ where: { id } });
        if (!period) {
            return NextResponse.json({ error: 'Payroll batch not found in Supabase database' }, { status: 404 });
        }

        const linkedExpense = await findPayrollExpense(prisma, id, period.endDate);

        await prisma.$transaction([
            // Delete salaries associated with the period, then the period itself
            prisma.salary.deleteMany({ where: { periodId: id } }),
            prisma.payrollPeriod.delete({ where: { id } }),
            // And the Payroll expense logged for this batch
            ...(linkedExpense ? [prisma.expense.delete({ where: { id: linkedExpense.id } })] : [])
        ]);

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('DELETE /api/payroll/[id] error:', error);
        return NextResponse.json({ error: error?.message || 'Failed to delete payroll from Supabase' }, { status: 500 });
    }
}
