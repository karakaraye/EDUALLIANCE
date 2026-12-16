/**
 * Investor payout schedule helpers, shared by the repayment modal and alerts.
 * Monthly payouts are profit only over the investor's tenor; principal is
 * returned once, through the close/refund flow.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type InvestorLike = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ExpenseLike = any;

export const investorTenor = (inv: InvestorLike): number =>
    Number(inv?.tenorMonths) > 0 ? Number(inv.tenorMonths) : 12;

export const investorMonthlyProfit = (inv: InvestorLike): number =>
    (Number(inv?.amountInvested) || 0) * ((Number(inv?.interestRate) || 0) / 100);

/** Tag stored in a payout expense's description: investor id + payment number. */
export const investorPaymentKey = (investorId: string, paymentNumber: number): string =>
    `[inv:${investorId}#${paymentNumber}]`;

export const investorPaymentDescription = (
    inv: InvestorLike, paymentNumber: number, monthStr: string
): string =>
    `Investor Payout - ${inv.name} (Payment ${paymentNumber}/${investorTenor(inv)}, ${monthStr}) ${investorPaymentKey(inv.id, paymentNumber)}`;

/**
 * True when the payout has been logged as an expense. Matches on the id key;
 * payouts logged before the key existed are matched by their old description.
 */
export const isInvestorPaymentPaid = (
    expenses: ExpenseLike[], inv: InvestorLike, paymentNumber: number, monthStr: string
): boolean => {
    const key = investorPaymentKey(inv.id, paymentNumber);
    const legacyDesc = `Investor Payout - ${inv.name} (Payment ${paymentNumber}/12, ${monthStr})`;
    return expenses.some(exp =>
        exp?.category === 'Investor Payout' &&
        (String(exp.desc).includes(key) || exp.desc === legacyDesc)
    );
};
