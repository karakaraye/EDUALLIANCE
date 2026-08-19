// Global in-memory data store shared across all Next.js API route bundles

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const globalStore = globalThis as unknown as {
    __EDU_INVESTORS__?: any[];
    __EDU_EXPENSES__?: any[];
    __EDU_LOANS__?: any[];
    __EDU_PAYROLL__?: any[];
};

export const memoryInvestorsStore = globalStore.__EDU_INVESTORS__ || (globalStore.__EDU_INVESTORS__ = []);
export const memoryExpensesStore = globalStore.__EDU_EXPENSES__ || (globalStore.__EDU_EXPENSES__ = []);
export const memoryLoansStore = globalStore.__EDU_LOANS__ || (globalStore.__EDU_LOANS__ = []);
export const memoryPayrollStore = globalStore.__EDU_PAYROLL__ || (globalStore.__EDU_PAYROLL__ = []);

export function isRealDatabaseConfigured(): boolean {
    const url = process.env.DATABASE_URL;
    if (!url) return false;
    if (url.includes('YOUR-PROJECT-REF') || url.includes('YOUR-PASSWORD') || url.includes('[') || url.includes(']')) {
        return false;
    }
    return true;
}
