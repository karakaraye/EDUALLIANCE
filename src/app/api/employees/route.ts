import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export let mockEmployees: any[] = [
    { id: 'emp-1', name: 'Mr Moses Celestine', email: 'mosescelestine@edualliance.com', basicSalary: 85000, allowances: 0 },
    { id: 'emp-2', name: 'Mrs Oduola Blessing', email: 'oduolablessing@edualliance.com', basicSalary: 85000, allowances: 0 },
    { id: 'emp-3', name: 'Mrs Obebe Margaret', email: 'obebemargaret@edualliance.com', basicSalary: 85000, allowances: 0 },
    { id: 'emp-4', name: 'Mr Uchenna Victor Chekwube', email: 'uchennavictor@edualliance.com', basicSalary: 85000, allowances: 0 }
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
            }
        });

        if (employees.length === 0) return NextResponse.json(mockEmployees);

        return NextResponse.json(employees);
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

        if (process.env.DATABASE_URL) {
            try {
                const existing = await prisma.user.findUnique({ where: { id: empId } });
                if (existing) {
                    const updated = await prisma.user.update({
                        where: { id: empId },
                        data: {
                            name: body.name,
                            basicSalary: basicSalary
                        }
                    });
                    return NextResponse.json(updated);
                } else {
                    const newEmp = await prisma.user.create({
                        data: {
                            id: empId,
                            name: body.name,
                            email: dummyEmail,
                            role: 'EMPLOYEE',
                            basicSalary: basicSalary
                        }
                    });
                    return NextResponse.json(newEmp);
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
            allowancesList: body.allowancesList || {},
            bankName: body.bankName || '',
            accountNumber: body.accountNumber || '',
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

