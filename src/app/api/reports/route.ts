import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function safeParseDate(val: any): Date {
    if (!val) return new Date();
    if (val instanceof Date && !isNaN(val.getTime())) return val;
    const timestamp = Date.parse(String(val));
    if (!isNaN(timestamp)) return new Date(timestamp);
    return new Date();
}

export async function GET() {
    try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const ledgerEntries: any[] = [];
        const seenIds = new Set<string>();

        // 1. Fetch Expenses from Supabase
        const dbExpenses = await prisma.expense.findMany({
            include: { manager: true },
            orderBy: { date: 'desc' }
        });

        dbExpenses.forEach(e => {
            // Payroll batches are listed below from the Salary rows; the Payroll
            // expense created for each batch would count the same money twice.
            if (e.category === 'Payroll') return;
            const id = `EXP-${e.id.substring(0, 8).toUpperCase()}`;
            if (!seenIds.has(id)) {
                seenIds.add(id);
                ledgerEntries.push({
                    id,
                    rawId: e.id,
                    type: 'Expense',
                    description: e.description,
                    category: e.category,
                    amount: Number(e.amount) || 0,
                    date: safeParseDate(e.date).toISOString(),
                    status: e.status
                });
            }
        });

        // 2. Fetch Salaries from Supabase
        const dbSalaries = await prisma.salary.findMany({
            include: { period: true, employee: true },
            orderBy: { createdAt: 'desc' }
        });

        dbSalaries.forEach(s => {
            const id = `PAY-${s.id.substring(0, 8).toUpperCase()}`;
            if (!seenIds.has(id)) {
                seenIds.add(id);
                ledgerEntries.push({
                    id,
                    rawId: s.id,
                    type: 'Payroll',
                    description: `Salary Payment for ${s.employee?.name || s.employeeId}`,
                    category: 'Salaries & Wages',
                    amount: Number(s.netAmount) || 0,
                    date: safeParseDate(s.period?.endDate || s.createdAt).toISOString(),
                    status: s.status || 'PAID'
                });
            }
        });

        // 3. Fetch Investors from Supabase
        const dbInvestors = await prisma.investor.findMany({
            orderBy: { dateInvested: 'desc' }
        });

        dbInvestors.forEach(i => {
            const id = `INV-${i.id.substring(0, 8).toUpperCase()}`;
            if (!seenIds.has(id)) {
                seenIds.add(id);
                ledgerEntries.push({
                    id,
                    rawId: i.id,
                    type: 'Investment',
                    description: `Capital Inflow from ${i.name}`,
                    category: 'Equity / Capital',
                    amount: Number(i.amountInvested) || 0,
                    date: safeParseDate(i.dateInvested).toISOString(),
                    status: i.status || 'ACTIVE'
                });
            }
        });

        // 4. Fetch Loans & Repayments from Supabase
        const dbLoans = await prisma.loan.findMany({
            orderBy: { createdAt: 'desc' }
        });

        dbLoans.forEach(loan => {
            const loanIdStr = `LOAN-${loan.id}`;
            if (!seenIds.has(loanIdStr)) {
                seenIds.add(loanIdStr);

                const amount = Number(loan.amount) || 0;
                const rate = Number(loan.interestRate || 0);
                const duration = Number(loan.durationMonths || 12);
                const interestTotal = amount * (rate / 100) * duration;
                const expectedTotal = amount + interestTotal;
                // Share of each repayment that is interest rather than returned principal
                const interestShare = expectedTotal > 0 ? interestTotal / expectedTotal : 0;
                const disburseDateObj = safeParseDate(loan.disburseDate);
                // One-off processing fee, deducted from the disbursement (default 6.5%)
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const storedRate = (loan.repayments as any)?.oneOffRate;
                const oneOffRate = storedRate !== undefined && !isNaN(Number(storedRate)) ? Number(storedRate) : 6.5;
                const feeIncome = amount * (oneOffRate / 100);

                // Loan Disbursement Outflow
                ledgerEntries.push({
                    id: loanIdStr,
                    rawId: loan.id,
                    type: 'Loan',
                    description: `Loan Disbursement to ${loan.name}`,
                    category: 'Disbursement',
                    amount: amount,
                    expectedReturn: expectedTotal,
                    feeIncome,
                    date: disburseDateObj.toISOString(),
                    status: loan.status || 'Active'
                });

                // Individual Loan Repayment Inflows
                const repayments = typeof loan.repayments === 'object' && loan.repayments !== null ? loan.repayments : {};
                const monthlyPayment = duration > 0 ? expectedTotal / duration : 0;

                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                Object.keys(repayments as any).forEach(key => {
                    const monthNum = parseInt(key, 10);
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    const rec = (repayments as any)[key];
                    let paidAmount = 0;
                    if (rec === true) paidAmount = monthlyPayment;
                    else if (typeof rec === 'number') paidAmount = rec;

                    if (paidAmount > 0 && !isNaN(monthNum)) {
                        const repId = `REP-${loan.id}-${monthNum}`;
                        if (!seenIds.has(repId)) {
                            seenIds.add(repId);
                            const paymentDueDate = new Date(
                                disburseDateObj.getFullYear(),
                                disburseDateObj.getMonth() + monthNum,
                                disburseDateObj.getDate()
                            );
                            ledgerEntries.push({
                                id: repId,
                                rawId: `${loan.id}-${monthNum}`,
                                type: 'Income',
                                description: `Loan Repayment from ${loan.name} (Installment #${monthNum})`,
                                category: 'Loan Collection',
                                amount: paidAmount,
                                interestPortion: paidAmount * interestShare,
                                date: safeParseDate(paymentDueDate).toISOString(),
                                status: 'COMPLETED'
                            });
                        }
                    }
                });
            }
        });

        // Sort all ledger entries chronologically (newest first)
        ledgerEntries.sort((a, b) => safeParseDate(b.date).getTime() - safeParseDate(a.date).getTime());

        // Calculate Summaries
        const totalExpenses = ledgerEntries.filter(e => e.type === 'Expense' && e.status !== 'REJECTED').reduce((sum, e) => sum + e.amount, 0);
        const totalPayroll = ledgerEntries.filter(e => e.type === 'Payroll').reduce((sum, e) => sum + e.amount, 0);
        const totalInvestorsPrincipal = ledgerEntries.filter(e => e.type === 'Investment').reduce((sum, e) => sum + e.amount, 0);
        
        // Calculate expected returns on active investments
        const totalInvestorsPayout = dbInvestors.filter(i => i.status !== 'CLOSED').reduce((sum, inv) => {
            const amount = Number(inv.amountInvested) || 0;
            const rate = Number(inv.interestRate) || 0; // a 0% rate stays 0%
            const tenor = inv.tenorMonths > 0 ? inv.tenorMonths : 12;
            return sum + amount + (tenor * amount * (rate / 100));
        }, 0);

        return NextResponse.json({
            summary: {
                totalExpenses,
                totalPayroll,
                totalInvestorsPrincipal,
                totalInvestorsPayout
            },
            ledger: ledgerEntries
        });
    } catch (error: any) {
        console.error('GET /api/reports error:', error);
        return NextResponse.json({
            summary: { totalExpenses: 0, totalPayroll: 0, totalInvestorsPrincipal: 0, totalInvestorsPayout: 0 },
            ledger: []
        });
    }
}
