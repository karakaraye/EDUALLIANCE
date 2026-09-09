import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export let mockEmployees: any[] = [
    { id: 'emp-1', name: 'Mr Moses Celestine', email: 'mosescelestine@edualliance.com', basicSalary: 85000, allowances: 0, allowancesList: { housing: 0, transport: 0, lunch: 0, wardrobe: 0, education: 0 }, bankName: '', accountNumber: '' },
    { id: 'emp-2', name: 'Mrs Oduola Blessing', email: 'oduolablessing@edualliance.com', basicSalary: 85000, allowances: 0, allowancesList: { housing: 0, transport: 0, lunch: 0, wardrobe: 0, education: 0 }, bankName: '', accountNumber: '' },
    { id: 'emp-3', name: 'Mrs Obebe Margaret', email: 'obebemargaret@edualliance.com', basicSalary: 85000, allowances: 0, allowancesList: { housing: 0, transport: 0, lunch: 0, wardrobe: 0, education: 0 }, bankName: '', accountNumber: '' },
    { id: 'emp-4', name: 'Mr Uchenna Victor Chekwube', email: 'uchennavictor@edualliance.com', basicSalary: 85000, allowances: 0, allowancesList: { housing: 0, transport: 0, lunch: 0, wardrobe: 0, education: 0 }, bankName: '', accountNumber: '' }
];

export async function GET() {
    try {
        if (!process.env.DATABASE_URL) {
            return NextResponse.json(mockEmployees);
        }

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

        if (employees.length === 0) return NextResponse.json(mockEmployees);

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
    } catch (error) {
        console.error('Failed to fetch employees:', error);
        return NextResponse.json(mockEmployees);
    }
}

export async function POST(req: Request) {
    try {
        const body = await req.json();
        if (!body.name) return NextResponse.json({ error: 'Name is required' }, { status: 400 });
        
        const empId = body.id || `emp-${Date.now()}`;
        const dummyEmail = body.email || `${body.name.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}-${Date.now()}@edualliance.test`;
        const basicSalary = Number(body.basicSalary || body.baseSalary || 0);
        const allowancesList = body.allowancesList || { housing: 0, transport: 0, lunch: 0, wardrobe: 0, education: 0 };
        const bankName = String(body.bankName || '').trim();
        const accountNumber = String(body.accountNumber || '').trim();
        const bankDetailsStr = bankName || accountNumber ? `${bankName} - ${accountNumber}` : null;

        if (process.env.DATABASE_URL) {
            try {
                const existing = await prisma.user.findUnique({ where: { id: empId } });
                if (existing) {
                    const updated = await prisma.user.update({
                        where: { id: empId },
                        data: {
                            name: body.name,
                            basicSalary: basicSalary,
                            allowances: allowancesList,
                            bankDetails: bankDetailsStr
                        }
                    });
                    return NextResponse.json({
                        ...updated,
                        allowancesList,
                        bankName,
                        accountNumber
                    });
                } else {
                    const newEmp = await prisma.user.create({
                        data: {
                            id: empId,
                            name: body.name,
                            email: dummyEmail,
                            role: 'EMPLOYEE',
                            basicSalary: basicSalary,
                            allowances: allowancesList,
                            bankDetails: bankDetailsStr
                        }
                    });
                    return NextResponse.json({
                        ...newEmp,
                        allowancesList,
                        bankName,
                        accountNumber
                    });
                }
            } catch (dbErr) {
                console.error("Prisma POST /api/employees error, using memory fallback:", dbErr);
            }
        }

        // In-Memory Fallback
        const newEmpObj = {
            id: empId,
            name: body.name,
            email: dummyEmail,
            basicSalary: basicSalary,
            allowances: Object.values(allowancesList).reduce((a: number, b: any) => a + (Number(b) || 0), 0),
            allowancesList: allowancesList,
            bankName: bankName,
            accountNumber: accountNumber,
            bankDetails: bankDetailsStr,
            breakdown: body.breakdown || null
        };

        const existingIdx = mockEmployees.findIndex(e => e.id === empId || e.name.toLowerCase() === body.name.toLowerCase());
        if (existingIdx >= 0) {
            mockEmployees[existingIdx] = { ...mockEmployees[existingIdx], ...newEmpObj };
        } else {
            mockEmployees.push(newEmpObj);
        }

        return NextResponse.json(newEmpObj);
    } catch (error) {
        console.error('POST /api/employees error:', error);
        return NextResponse.json({ error: 'Failed to create employee' }, { status: 500 });
    }
}

export async function DELETE(req: Request) {
    try {
        const { searchParams } = new URL(req.url);
        const id = searchParams.get('id');
        if (!id) return NextResponse.json({ error: 'ID is required' }, { status: 400 });

        if (process.env.DATABASE_URL) {
            try {
                await prisma.user.delete({ where: { id } }).catch(err => console.error("Prisma delete user err:", err));
            } catch (e) {
                console.error("Prisma delete err:", e);
            }
        }

        mockEmployees = mockEmployees.filter(e => e.id !== id);
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('DELETE /api/employees error:', error);
        return NextResponse.json({ error: 'Failed to delete employee' }, { status: 500 });
    }
}


