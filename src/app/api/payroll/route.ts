import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { round2 } from '@/utils/payroll-utils';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
    try {
        const periods = await prisma.payrollPeriod.findMany({
            include: {
                salaries: true
            },
            orderBy: {
                startDate: 'desc'
            }
        });

        const formattedRuns = periods.map(p => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const totalAmount = p.salaries.reduce((sum: any, s: any) => sum + s.netAmount, 0);
            return {
                id: p.id,
                date: new Date(p.endDate).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }),
                employees: p.salaries.length,
                amount: totalAmount,
                status: p.salaries[0]?.status || 'PENDING'
            };
        });

        return NextResponse.json(formattedRuns);
    } catch (error: any) {
        console.error('GET /api/payroll error:', error);
        return NextResponse.json({ error: error?.message || 'Failed to fetch payroll from database' }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { employees, month } = body;

        if (!Array.isArray(employees) || employees.length === 0) {
            return NextResponse.json({ error: 'Please add at least one employee to the roster.' }, { status: 400 });
        }

        if (!month) {
            return NextResponse.json({ error: 'Payroll month is required.' }, { status: 400 });
        }

        let startOfMonth: Date, endOfMonth: Date;
        if (month) {
            const [year, m] = month.split('-');
            startOfMonth = new Date(parseInt(year), parseInt(m) - 1, 1);
            endOfMonth = new Date(parseInt(year), parseInt(m), 0);
        } else {
            const now = new Date();
            startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
            endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        }

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const totalNet = round2(employees.reduce((sum: number, emp: any) => sum + (Number(emp.breakdown?.net) || 0), 0));
        const dateStr = endOfMonth.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });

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
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const salaryData = employees.map((emp: any) => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const allowancesTotal = round2(Number(Object.values(emp.allowancesList || {}).reduce((a: any, b: any) => Number(a) + Number(b), 0)));
            return {
                employeeId: String(emp.employeeId),
                basicSalary: round2(Number(emp.baseSalary) || 0),
                allowances: round2(Number(allowancesTotal) || 0),
                grossAmount: round2(Number(emp.breakdown?.gross) || 0),
                deductions: round2(Number(emp.breakdown?.totalDeductions) || 0),
                netAmount: round2(Number(emp.breakdown?.net) || 0),
                status: 'PENDING' as const
            };
        });

        // 3. Create PayrollPeriod in Supabase
        const period = await prisma.payrollPeriod.create({
            data: {
                startDate: startOfMonth,
                endDate: endOfMonth,
                salaries: {
                    create: salaryData
                }
            }
        });

        // 4. Log Expense entry in Supabase
        let adminUser = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
        if (!adminUser) adminUser = await prisma.user.findFirst();
        if (!adminUser) {
            adminUser = await prisma.user.create({
                data: { name: 'System Admin', email: 'admin@edualliance.com', role: 'ADMIN' }
            });
        }

        await prisma.expense.create({
            data: {
                amount: totalNet,
                category: 'Payroll',
                description: `Monthly Payroll Batch - ${dateStr}`,
                date: endOfMonth,
                status: 'PENDING',
                managerId: adminUser.id
            }
        }).catch(err => console.error("Failed to create expense record for payroll:", err));

        return NextResponse.json({ success: true, periodId: period.id });
    } catch (error: any) {
        console.error('POST /api/payroll error:', error);
        return NextResponse.json({ error: error?.message || 'Failed to save payroll to Supabase' }, { status: 500 });
    }
}
