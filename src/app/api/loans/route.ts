import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { memoryLoansStore, isRealDatabaseConfigured, saveAllToDisk } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export { memoryLoansStore };

export async function GET() {
    try {
        if (isRealDatabaseConfigured()) {
            try {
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

                memoryLoansStore.length = 0;
                memoryLoansStore.push(...formatted);
                saveAllToDisk();

                return NextResponse.json(formatted);
            } catch (dbErr) {
                console.error("Prisma GET /api/loans error, using disk fallback:", dbErr);
            }
        }

        return NextResponse.json(memoryLoansStore);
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

        const parsedDate = body.disburseDate ? new Date(body.disburseDate) : new Date();
        const validDisburseDate = isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
        const formattedDate = validDisburseDate.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric', timeZone: 'UTC' });

        // Try database insert if DATABASE_URL is configured
        if (process.env.DATABASE_URL) {
            try {
                const existingLoan = await prisma.loan.findUnique({
                    where: { id: loanId }
                });

                if (existingLoan) {
                    return NextResponse.json({ error: `Loan ID "${loanId}" already exists. Please enter a different ID.` }, { status: 400 });
                }

                await prisma.loan.create({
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
                        referenceId: loanId,
                        amount: amount,
                        description: `Loan disbursement for ${borrowerName} (${loanId})`
                    }
                }).catch(err => {
                    console.error('Failed to log ledger disbursement:', err);
                });
            } catch (dbErr: any) {
                console.error("Prisma POST error:", dbErr);
                if (dbErr?.code === 'P2002') {
                    return NextResponse.json({ error: `Loan ID "${loanId}" already exists. Please enter a different ID.` }, { status: 400 });
                }
            }
        }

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
        saveAllToDisk();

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

                await prisma.loan.update({
                    where: { id: id },
                    data: updateData
                });
            } catch (dbErr) {
                console.error("Prisma PUT error, updating memory fallback:", dbErr);
            }
        }

        // Persistent file store update
        const idx = memoryLoansStore.findIndex(l => l.id === id);
        if (idx !== -1) {
            if (status !== undefined) memoryLoansStore[idx].status = status;
            if (amountLeft !== undefined) memoryLoansStore[idx].amountLeft = Number(amountLeft);
            if (name !== undefined) memoryLoansStore[idx].name = String(name);
            if (durationMonths !== undefined) memoryLoansStore[idx].durationMonths = Number(durationMonths);
            if (interestRate !== undefined) memoryLoansStore[idx].rate = Number(interestRate);
            if (repayments !== undefined) memoryLoansStore[idx].repayments = repayments;
            if (amount !== undefined) memoryLoansStore[idx].amount = Number(amount);
        }
        saveAllToDisk();

        return NextResponse.json({ success: true, updatedLoan: idx !== -1 ? memoryLoansStore[idx] : undefined });
    } catch (error: any) {
        console.error('PUT /api/loans error:', error);
        return NextResponse.json({ error: error?.message || 'Internal Server Error' }, { status: 500 });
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
        saveAllToDisk();

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('DELETE /api/loans error:', error);
        return NextResponse.json({ error: error?.message || 'Internal Server Error' }, { status: 500 });
    }
}


