import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { memoryLoansStore, isRealDatabaseConfigured } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export { memoryLoansStore };

export async function GET() {
    try {
        if (!isRealDatabaseConfigured()) {
            return NextResponse.json(memoryLoansStore);
        }

        const loans = await prisma.loan.findMany({
            orderBy: { createdAt: 'desc' }
        });

        // Map to exact frontend shape
        const formatted = loans.map(loan => ({
            id: loan.id,
            name: loan.name,
            image: loan.avatar || `https://i.pravatar.cc/150?u=${Math.random()}`,
            amount: loan.amount,
            rate: loan.interestRate,
            durationMonths: loan.durationMonths,
            amountLeft: loan.amountLeft,
            status: loan.status,
            repayments: typeof loan.repayments === 'object' && loan.repayments !== null ? loan.repayments : {},
            disburseDate: new Date(loan.disburseDate).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric', timeZone: 'UTC' })
        }));

        return NextResponse.json(formatted);
    } catch (error) {
        console.error('GET /api/loans error:', error);
        return NextResponse.json(memoryLoansStore);
    }
}

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        
        let loanId = String(body.id || '').trim();
        if (!loanId) {
            loanId = `LN/ED/${Math.floor(Math.random() * 9000 + 1000)}`;
        } else if (!loanId.startsWith('LN/ED/')) {
            loanId = `LN/ED/${loanId}`;
        }

        const borrowerName = String(body.name || '').trim();
        if (!borrowerName) {
            return NextResponse.json({ error: 'Borrower name is required' }, { status: 400 });
        }

        const amount = Number(body.amount);
        if (isNaN(amount) || amount <= 0) {
            return NextResponse.json({ error: 'Principal amount must be greater than 0' }, { status: 400 });
        }

        const rate = Number(body.rate);
        if (isNaN(rate) || rate < 0) {
            return NextResponse.json({ error: 'Interest rate cannot be negative' }, { status: 400 });
        }

        const durationMonths = Number(body.durationMonths);
        if (isNaN(durationMonths) || durationMonths <= 0) {
            return NextResponse.json({ error: 'Duration in months must be greater than 0' }, { status: 400 });
        }

        // Try database insert if DATABASE_URL is configured
        if (process.env.DATABASE_URL) {
            try {
                const existingLoan = await prisma.loan.findUnique({
                    where: { id: loanId }
                });

                if (existingLoan) {
                    return NextResponse.json({ error: `Loan ID "${loanId}" already exists. Please enter a different ID.` }, { status: 400 });
                }

                const parsedDate = body.disburseDate ? new Date(body.disburseDate) : new Date();
                const validDisburseDate = isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

                const loan = await prisma.loan.create({
                    data: {
                        id: loanId,
                        name: borrowerName,
                        avatar: body.image || `https://i.pravatar.cc/150?u=${Math.random()}`,
                        amount: amount,
                        interestRate: rate,
                        durationMonths: durationMonths,
                        amountLeft: Number(body.amountLeft) || amount,
                        status: body.status || 'Active',
                        disburseDate: validDisburseDate
                    }
                });

                await prisma.ledger.create({
                    data: {
                        type: 'DISBURSEMENT',
                        referenceId: loan.id,
                        amount: loan.amount,
                        description: `Loan disbursement for ${loan.name} (${loan.id})`
                    }
                }).catch(err => {
                    console.error('Failed to log ledger disbursement:', err);
                });

                return NextResponse.json({ success: true, loan });
            } catch (dbErr: any) {
                console.error("Prisma POST error, falling back to in-memory store:", dbErr);
                if (dbErr?.code === 'P2002') {
                    return NextResponse.json({ error: `Loan ID "${loanId}" already exists. Please enter a different ID.` }, { status: 400 });
                }
            }
        }

        // In-Memory Fallback when DATABASE_URL is not set or DB unreachable
        const existsInMemory = memoryLoansStore.some(l => l.id === loanId);
        if (existsInMemory) {
            return NextResponse.json({ error: `Loan ID "${loanId}" already exists. Please enter a different ID.` }, { status: 400 });
        }

        const parsedDate = body.disburseDate ? new Date(body.disburseDate) : new Date();
        const formattedDate = !isNaN(parsedDate.getTime()) 
            ? parsedDate.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric', timeZone: 'UTC' }) 
            : 'Aug 19, 2026';

        const newLoanObj = {
            id: loanId,
            name: borrowerName,
            image: body.image || `https://i.pravatar.cc/150?u=${Math.random()}`,
            amount: amount,
            rate: rate,
            durationMonths: durationMonths,
            amountLeft: Number(body.amountLeft) || amount,
            status: body.status || 'Active',
            disburseDate: formattedDate,
            repayments: {}
        };

        memoryLoansStore.unshift(newLoanObj);
        return NextResponse.json({ success: true, loan: newLoanObj });
    } catch (error: any) {
        console.error('POST /api/loans error:', error);
        return NextResponse.json({ error: error?.message || 'Internal Server Error' }, { status: 500 });
    }
}

export async function PUT(req: NextRequest) {
    try {
        const body = await req.json();
        const { id, status, amountLeft, name, durationMonths, interestRate, repayments, amount } = body;

        if (process.env.DATABASE_URL) {
            try {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const updateData: any = {};
                if (status !== undefined) updateData.status = status;
                if (amountLeft !== undefined) updateData.amountLeft = Number(amountLeft);
                if (name !== undefined) updateData.name = String(name);
                if (durationMonths !== undefined) updateData.durationMonths = Number(durationMonths);
                if (interestRate !== undefined) updateData.interestRate = Number(interestRate);
                if (repayments !== undefined) updateData.repayments = repayments;
                if (amount !== undefined) updateData.amount = Number(amount);

                const updatedLoan = await prisma.loan.update({
                    where: { id: id },
                    data: updateData
                });

                return NextResponse.json({ success: true, updatedLoan });
            } catch (dbErr) {
                console.error("Prisma PUT error, updating memory store:", dbErr);
            }
        }

        // Memory Store Fallback
        const idx = memoryLoansStore.findIndex(l => l.id === id);
        if (idx !== -1) {
            if (status !== undefined) memoryLoansStore[idx].status = status;
            if (amountLeft !== undefined) memoryLoansStore[idx].amountLeft = Number(amountLeft);
            if (name !== undefined) memoryLoansStore[idx].name = String(name);
            if (durationMonths !== undefined) memoryLoansStore[idx].durationMonths = Number(durationMonths);
            if (interestRate !== undefined) memoryLoansStore[idx].rate = Number(interestRate);
            if (repayments !== undefined) memoryLoansStore[idx].repayments = repayments;
            if (amount !== undefined) memoryLoansStore[idx].amount = Number(amount);
            return NextResponse.json({ success: true, updatedLoan: memoryLoansStore[idx] });
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('PUT /api/loans error:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const id = searchParams.get('id');
        if (!id) return NextResponse.json({ error: 'ID is required' }, { status: 400 });

        if (process.env.DATABASE_URL) {
            try {
                await prisma.loan.delete({
                    where: { id: id }
                });
            } catch (dbErr) {
                console.error("Prisma DELETE error, removing from memory store:", dbErr);
            }
        }

        const filteredLoans = memoryLoansStore.filter(l => l.id !== id);
        memoryLoansStore.length = 0;
        memoryLoansStore.push(...filteredLoans);
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('DELETE /api/loans error:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}

