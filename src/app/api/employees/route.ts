import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
    try {
        const employees = await prisma.user.findMany({
            where: {
                role: 'EMPLOYEE',
            },
            select: {
                id: true,
                name: true,
                email: true,
                department: {
                    select: {
                        name: true
                    }
                },
                basicSalary: true,
                allowances: true,
                bankDetails: true,
            },
            orderBy: {
                name: 'asc'
            }
        });

        const formatted = employees.map(emp => {
            let allowancesList = {
                housing: 0,
                transport: 0,
                lunch: 0,
                wardrobe: 0,
                education: 0
            };

            if (emp.allowances) {
                try {
                    const parsed = typeof emp.allowances === 'string' ? JSON.parse(emp.allowances) : emp.allowances;
                    if (typeof parsed === 'object' && parsed !== null) {
                        allowancesList = { ...allowancesList, ...parsed };
                    }
                } catch {
                    // Ignore parse error, use default
                }
            }

            let bankName = '';
            let accountNumber = '';
            if (emp.bankDetails) {
                if (emp.bankDetails.includes(' - ')) {
                    const parts = emp.bankDetails.split(' - ');
                    bankName = parts[0]?.trim() || '';
                    accountNumber = parts[1]?.trim() || '';
                } else {
                    try {
                        const parsed = JSON.parse(emp.bankDetails);
                        bankName = parsed.bankName || '';
                        accountNumber = parsed.accountNumber || '';
                    } catch {
                        bankName = emp.bankDetails;
                    }
                }
            }

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const totalAllowances = Object.values(allowancesList).reduce((a: number, b: any) => a + (Number(b) || 0), 0);

            return {
                id: emp.id,
                name: emp.name,
                email: emp.email,
                department: emp.department?.name || null,
                basicSalary: emp.basicSalary,
                allowances: totalAllowances,
                allowancesList,
                bankName,
                accountNumber,
                bankDetails: emp.bankDetails || `${bankName} - ${accountNumber}`
            };
        });

        return NextResponse.json(formatted);
    } catch (error: any) {
        console.error('Failed to fetch employees from Supabase:', error);
        return NextResponse.json({ error: error?.message || 'Failed to fetch employees from database' }, { status: 500 });
    }
}

export async function POST(req: Request) {
    try {
        const body = await req.json();
        if (!body.name) return NextResponse.json({ error: 'Name is required' }, { status: 400 });

        const empId = body.id;
        const dummyEmail = body.email || `${body.name.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}-${Date.now()}@edualliance.com`;
        const basicSalary = Number(body.basicSalary || body.baseSalary || 0);
        const allowancesList = body.allowancesList || { housing: 0, transport: 0, lunch: 0, wardrobe: 0, education: 0 };
        const bankName = String(body.bankName || '').trim();
        const accountNumber = String(body.accountNumber || '').trim();
        const bankDetailsStr = bankName || accountNumber ? `${bankName} - ${accountNumber}` : null;

        let user;
        if (empId) {
            const existing = await prisma.user.findUnique({ where: { id: empId } });
            if (existing) {
                user = await prisma.user.update({
                    where: { id: empId },
                    data: {
                        name: body.name,
                        basicSalary: basicSalary,
                        allowances: allowancesList,
                        bankDetails: bankDetailsStr || existing.bankDetails
                    }
                });
            }
        }

        if (!user) {
            user = await prisma.user.create({
                data: {
                    name: body.name,
                    email: dummyEmail,
                    role: 'EMPLOYEE',
                    basicSalary: basicSalary,
                    allowances: allowancesList,
                    bankDetails: bankDetailsStr
                }
            });
        }

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const totalAllowances = Object.values(allowancesList).reduce((a: number, b: any) => a + (Number(b) || 0), 0);

        const newEmpObj = {
            id: user.id,
            name: user.name,
            email: user.email,
            basicSalary: user.basicSalary,
            allowances: totalAllowances,
            allowancesList: allowancesList,
            bankName: bankName,
            accountNumber: accountNumber,
            bankDetails: bankDetailsStr
        };

        return NextResponse.json(newEmpObj);
    } catch (error: any) {
        console.error('POST /api/employees error:', error);
        return NextResponse.json({ error: error?.message || 'Failed to save employee to Supabase' }, { status: 500 });
    }
}

export async function DELETE(req: Request) {
    try {
        const { searchParams } = new URL(req.url);
        const id = searchParams.get('id');
        if (!id) return NextResponse.json({ error: 'ID is required' }, { status: 400 });

        // Salary rows reference the employee, so deleting them would hit the FK
        // constraint (and destroy payroll history). Say so clearly instead.
        const salaryCount = await prisma.salary.count({ where: { employeeId: id } });
        if (salaryCount > 0) {
            return NextResponse.json({
                error: `This employee has ${salaryCount} salary record(s) in payroll history and cannot be deleted.`
            }, { status: 409 });
        }

        await prisma.user.delete({ where: { id } });

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('DELETE /api/employees error:', error);
        if (error?.code === 'P2003') {
            return NextResponse.json({ error: 'This employee is referenced by other records and cannot be deleted.' }, { status: 409 });
        }
        if (error?.code === 'P2025') {
            return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
        }
        return NextResponse.json({ error: error?.message || 'Failed to delete employee from Supabase' }, { status: 500 });
    }
}
