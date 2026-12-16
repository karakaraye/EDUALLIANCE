import type { Prisma, PrismaClient } from '@prisma/client';

type Db = PrismaClient | Prisma.TransactionClient;

/** Month label used in payroll descriptions, e.g. "Dec 2026" (always UTC). */
export const payrollMonthLabel = (endDate: Date): string =>
    new Date(endDate).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });

/** Tag that links a Payroll expense to its PayrollPeriod. */
export const payrollExpenseTag = (periodId: string): string => `[${periodId}]`;

/** Description for the expense logged with a payroll batch. Always carries the period id. */
export const payrollExpenseDescription = (periodId: string, endDate: Date): string =>
    `Monthly Payroll Batch - ${payrollMonthLabel(endDate)} ${payrollExpenseTag(periodId)}`;

/** Description written by older versions, before the period id was included. */
const legacyPayrollExpenseDescription = (endDate: Date): string =>
    `Monthly Payroll Batch - ${payrollMonthLabel(endDate)}`;

/** True when an expense description belongs to the given payroll period. */
export const isPayrollExpenseFor = (description: string, periodId: string, endDate: Date): boolean =>
    description.includes(payrollExpenseTag(periodId)) || description === legacyPayrollExpenseDescription(endDate);

/**
 * Finds the Payroll expense linked to a period: by the period id tag, or, for
 * expenses written before the tag existed, by the exact old description when
 * exactly one such expense exists (so it can never pick another batch's row).
 */
export async function findPayrollExpense(db: Db, periodId: string, endDate: Date) {
    const tagged = await db.expense.findFirst({
        where: { category: 'Payroll', description: { contains: payrollExpenseTag(periodId) } }
    });
    if (tagged) return tagged;

    const legacy = await db.expense.findMany({
        where: { category: 'Payroll', description: legacyPayrollExpenseDescription(endDate) },
        take: 2
    });
    return legacy.length === 1 ? legacy[0] : null;
}
