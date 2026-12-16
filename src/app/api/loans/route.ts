import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { calculateLoanStatus } from '@/utils/loan-utils';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
    try {
        const loans = await prisma.loan.findMany({
            orderBy: { createdAt: 'desc' }
        });

        // Map to exact frontend shape
        const formatted = loans.map(loan => {
            const repaymentsObj = typeof loan.repayments === 'object' && loan.repayments !== null ? (loan.repayments as any) : {};
            const oneOffRate = repaymentsObj.oneOffRate !== undefined ? Number(repaymentsObj.oneOffRate) : 6.5;

            const base = {
                id: loan.id,
                name: loan.name,
                // No random external placeholder: the UI shows initials when there is no image
                image: loan.avatar || null,
                amount: loan.amount,
                rate: loan.interestRate,
                durationMonths: loan.durationMonths,
                amountLeft: loan.amountLeft,
                status: loan.status,
                repayments: repaymentsObj,
                oneOffRate: oneOffRate,
                disburseDate: new Date(loan.disburseDate).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric', timeZone: 'UTC' })
            };
            // Status (Active / Overdue / Paid Full) is derived here on the server
            // from the repayments and dates, instead of by each browser on load.
            const status = calculateLoanStatus({ ...base, disburseDate: loan.disburseDate });
            return { ...base, status };
        });

        // Persist status changes once, server-side, so reports see the same status
        const changed = formatted.filter((l, i) => l.status !== loans[i].status);
        if (changed.length > 0) {
            await prisma.$transaction(
                changed.map(l => prisma.loan.update({ where: { id: l.id }, data: { status: l.status } }))
            ).catch(err => console.error('Failed to persist loan statuses:', err));
        }

        return NextResponse.json(formatted);
    } catch (error: any) {
        console.error('GET /api/loans error:', error);
        return NextResponse.json({ error: error?.message || 'Failed to fetch loans from database' }, { status: 500 });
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

        const existingLoan = await prisma.loan.findUnique({
            where: { id: loanId }
        });

        if (existingLoan) {
            return NextResponse.json({ error: `Loan ID "${loanId}" already exists. Please enter a different ID.` }, { status: 400 });
        }

        const repaymentsData = typeof body.repayments === 'object' && body.repayments !== null ? { ...body.repayments } : {};
        if (body.oneOffRate !== undefined) {
            repaymentsData.oneOffRate = Number(body.oneOffRate);
        }

        const created = await prisma.loan.create({
            data: {
                id: loanId,
                name: borrowerName,
                avatar: body.image ? String(body.image) : null,
                amount: amount,
                interestRate: rate,
                durationMonths: durationMonths,
                amountLeft: Number(body.amountLeft) || amount,
                status: body.status || 'Active',
                disburseDate: validDisburseDate,
                repayments: repaymentsData
            }
        });

        // Record disbursement in Ledger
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

        const newLoanObj = {
            id: created.id,
            name: created.name,
            image: created.avatar,
            amount: created.amount,
            rate: created.interestRate,
            durationMonths: created.durationMonths,
            amountLeft: created.amountLeft,
            status: created.status,
            disburseDate: formattedDate,
            oneOffRate: repaymentsData.oneOffRate !== undefined ? Number(repaymentsData.oneOffRate) : 6.5,
            repayments: created.repayments || {}
        };

        return NextResponse.json({ success: true, loan: newLoanObj });
    } catch (error: any) {
        console.error('POST /api/loans error:', error);
        if (error?.code === 'P2002') {
            return NextResponse.json({ error: 'A loan with this ID already exists in the database.' }, { status: 400 });
        }
        return NextResponse.json({ error: error?.message || 'Failed to save loan to Supabase database.' }, { status: 500 });
    }
}

export async function PUT(req: NextRequest) {
    try {
        const body = await req.json();
        const { id, status, amountLeft, name, durationMonths, interestRate, repayments, amount, oneOffRate } = body;

        if (!id) {
            return NextResponse.json({ error: 'Loan ID is required' }, { status: 400 });
        }

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const updateData: any = {};
        if (status !== undefined) updateData.status = status;
        if (amountLeft !== undefined) updateData.amountLeft = Number(amountLeft);
        if (name !== undefined) updateData.name = String(name);
        if (durationMonths !== undefined) updateData.durationMonths = Number(durationMonths);
        if (interestRate !== undefined) updateData.interestRate = Number(interestRate);
        if (repayments !== undefined) updateData.repayments = repayments;
        if (amount !== undefined) updateData.amount = Number(amount);

        if (oneOffRate !== undefined) {
            // Merge into the repayments being written, or into the loan's stored
            // repayments when none were sent, so recorded installments are kept.
            let baseRepayments = updateData.repayments;
            if (baseRepayments === undefined) {
                const existing = await prisma.loan.findUnique({ where: { id }, select: { repayments: true } });
                if (!existing) {
                    return NextResponse.json({ error: 'Loan not found' }, { status: 404 });
                }
                baseRepayments = existing.repayments;
            }
            const currentRepayments = typeof baseRepayments === 'object' && baseRepayments !== null && !Array.isArray(baseRepayments) ? { ...baseRepayments } : {};
            currentRepayments.oneOffRate = Number(oneOffRate);
            updateData.repayments = currentRepayments;
        }

        const updated = await prisma.loan.update({
            where: { id: id },
            data: updateData
        });

        return NextResponse.json({ success: true, updatedLoan: updated });
    } catch (error: any) {
        console.error('PUT /api/loans error:', error);
        return NextResponse.json({ error: error?.message || 'Failed to update loan in Supabase database' }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const id = searchParams.get('id');
        if (!id) return NextResponse.json({ error: 'ID is required' }, { status: 400 });

        await prisma.loan.delete({
            where: { id: id }
        });

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('DELETE /api/loans error:', error);
        return NextResponse.json({ error: error?.message || 'Failed to delete loan from Supabase database' }, { status: 500 });
    }
}
