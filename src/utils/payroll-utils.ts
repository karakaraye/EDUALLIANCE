/**
 * Logic for salary calculations including exact allowance and deduction figures inputted by the user.
 * Preserves 2-decimal financial precision (kobo/cents) across all calculations.
 */

export interface SalaryBreakdown {
    gross: number;
    pension: number;
    paye: number;
    totalDeductions: number;
    net: number;
}

export const round2 = (num: number): number => {
    return Math.round((num + Number.EPSILON) * 100) / 100;
};

export const calculatePayroll = (
    baseSalary: number, 
    allowances: { housing?: number; transport?: number; lunch?: number; wardrobe?: number; education?: number } = {},
    payeAmount: number = 0,
    pensionAmount: number = 0
): SalaryBreakdown => {
    
    const housing = Number(allowances.housing) || 0;
    const transport = Number(allowances.transport) || 0;
    const lunch = Number(allowances.lunch) || 0;
    const wardrobe = Number(allowances.wardrobe) || 0;
    const education = Number(allowances.education) || 0;

    const totalAllowances = round2(housing + transport + lunch + wardrobe + education);
    const gross = round2(baseSalary + totalAllowances);
    
    // Pension manual input figure with exact 2-decimal precision
    const pension = round2(Number(pensionAmount) || 0);
    
    // PAYE manual flat figure with exact 2-decimal precision
    const paye = round2(Number(payeAmount) || 0);

    const totalDeductions = round2(pension + paye);
    const net = round2(gross - totalDeductions);

    return {
        gross,
        pension,
        paye,
        totalDeductions,
        net,
    };
};
