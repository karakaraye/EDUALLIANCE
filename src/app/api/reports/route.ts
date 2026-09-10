import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { memoryExpensesStore, memoryPayrollStore, memoryInvestorsStore, memoryLoansStore, isRealDatabaseConfigured } from '@/lib/store';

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

        // 1. Fetch Expenses (Prisma + Memory Store)
        if (isRealDatabaseConfigured()) {
            try {
                const dbExpenses = await prisma.expense.findMany({
                    include: { manager: true },
                    orderBy: { date: 'desc' }
                });

                dbExpenses.forEach(e => {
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
            } catch (err) {
                console.error("Failed to fetch DB expenses for reports:", err);
            }
        }

        memoryExpensesStore.forEach(e => {
            const id = e.id ? (e.id.startsWith('EXP-') ? e.id : `EXP-${e.id}`) : `EXP-${e.rawId || Date.now()}`;
            if (!seenIds.has(id)) {
                seenIds.add(id);
                ledgerEntries.push({
                    id,
                    rawId: e.rawId || e.id,
                    type: 'Expense',
                    description: e.desc || e.description || 'Expense Item',
                    category: e.category || 'Office',
                    amount: Number(e.amount) || 0,
                    date: safeParseDate(e.rawDate || e.date).toISOString(),
                    status: e.status || 'APPROVED'
                });
            }
        });

        // 2. Fetch Payroll (Prisma + Memory Store)
        if (isRealDatabaseConfigured()) {
            try {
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
            } catch (err) {
                console.error("Failed to fetch DB payroll for reports:", err);
            }
        }

        memoryPayrollStore.forEach(p => {
            const id = `PAY-${p.id}`;
            if (!seenIds.has(id)) {
                seenIds.add(id);
                ledgerEntries.push({
                    id,
                    rawId: p.id,
                    type: 'Payroll',
                    description: `Payroll Batch Run (${p.employees || 1} staff) - ${p.date}`,
                    category: 'Salaries & Wages',
                    amount: Number(p.amount) || 0,
                    date: safeParseDate(p.rawDate || p.date).toISOString(),
                    status: p.status === 'PAID' ? 'APPROVED' : 'PENDING'
                });
            }
        });

        // 3. Fetch Investors (Prisma + Memory Store)
        if (isRealDatabaseConfigured()) {
            try {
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
            } catch (err) {
                console.error("Failed to fetch DB investors for reports:", err);
            }
        }

        memoryInvestorsStore.forEach(i => {
            const id = `INV-${i.id}`;
            if (!seenIds.has(id)) {
                seenIds.add(id);
                ledgerEntries.push({
                    id,
                    rawId: i.id,
                    type: 'Investment',
                    description: `Capital Inflow from ${i.name}`,
                    category: 'Equity / Capital',
                    amount: Number(i.amountInvested) || 0,
                    date: safeParseDate(i.rawDate || i.dateInvested).toISOString(),
                    status: i.status || 'ACTIVE'
                });
            }
        });

        // 4. Fetch Loans & Loan Repayments (Prisma + Memory Store)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const processLoanForLedger = (loan: any) => {
            const loanIdStr = `LOAN-${loan.id}`;
            if (!seenIds.has(loanIdStr)) {
                seenIds.add(loanIdStr);

                const amount = Number(loan.amount) || 0;
                const rate = Number(loan.interestRate || loan.rate || 0);
                const duration = Number(loan.durationMonths || 12);
                const expectedTotal = amount + (amount * (rate / 100) * duration);
                const disburseDateObj = safeParseDate(loan.disburseDate || loan.rawDate);

                // Loan Disbursement Outflow
                ledgerEntries.push({
                    id: loanIdStr,
                    rawId: loan.id,
                    type: 'Loan',
                    description: `Loan Disbursement to ${loan.name}`,
                    category: 'Disbursement',
                    amount: amount,
                    expectedReturn: expectedTotal,
                    date: disburseDateObj.toISOString(),
                    status: loan.status || 'Active'
                });

                // Individual Loan Repayment Inflows
                const repayments = typeof loan.repayments === 'object' && loan.repayments !== null ? loan.repayments : {};
                const monthlyPayment = duration > 0 ? expectedTotal / duration : 0;

                Object.keys(repayments).forEach(key => {
                    const monthNum = parseInt(key, 10);
                    const rec = repayments[key];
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
                                date: safeParseDate(paymentDueDate).toISOString(),
                                status: 'COMPLETED'
                            });
                        }
                    }
                });
            }
        };

        if (isRealDatabaseConfigured()) {
            try {
                const dbLoans = await prisma.loan.findMany({
                    orderBy: { createdAt: 'desc' }
                });
                dbLoans.forEach(processLoanForLedger);
            } catch (err) {
                console.error("Failed to fetch DB loans for reports:", err);
            }
        }

        memoryLoansStore.forEach(processLoanForLedger);

        // Sort all ledger entries chronologically (newest first)
        ledgerEntries.sort((a, b) => safeParseDate(b.date).getTime() - safeParseDate(a.date).getTime());

        // Calculate Summaries
        const totalExpenses = ledgerEntries.filter(e => e.type === 'Expense').reduce((sum, e) => sum + e.amount, 0);
        const totalPayroll = ledgerEntries.filter(e => e.type === 'Payroll').reduce((sum, e) => sum + e.amount, 0);
        const totalInvestorsPrincipal = ledgerEntries.filter(e => e.type === 'Investment').reduce((sum, e) => sum + e.amount, 0);
        
        // Calculate expected returns on active investments
        const totalInvestorsPayout = ledgerEntries.filter(e => e.type === 'Investment' && e.status !== 'CLOSED').reduce((sum, inv) => {
            const amount = Number(inv.amount) || 0;
            const matchedInv = memoryInvestorsStore.find(m => m.id === inv.rawId || m.displayId === inv.id);
            const rate = Number(matchedInv?.interestRate || 5);
            return sum + amount + (12 * amount * (rate / 100));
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
    } catch (error) {
        console.error('GET /api/reports error:', error);
        return NextResponse.json({
            summary: { totalExpenses: 0, totalPayroll: 0, totalInvestorsPrincipal: 0, totalInvestorsPayout: 0 },
            ledger: []
        });
    }
}

