import fs from 'fs';
import path from 'path';

// Global in-memory + file-backed data store
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const globalStore = globalThis as unknown as {
    __EDU_INVESTORS__?: any[];
    __EDU_EXPENSES__?: any[];
    __EDU_LOANS__?: any[];
    __EDU_PAYROLL__?: any[];
    __EDU_EMPLOYEES__?: any[];
    __EDU_LEDGER__?: any[];
};

const STORAGE_FILE = path.join(process.cwd(), 'data', 'edualliance_storage.json');

function ensureDataDir(): void {
    const dir = path.dirname(STORAGE_FILE);
    if (!fs.existsSync(dir)) {
        try {
            fs.mkdirSync(dir, { recursive: true });
        } catch (e) {
            console.error("Failed to create data directory:", e);
        }
    }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function readDiskStorage(): Record<string, any[]> {
    ensureDataDir();
    if (!fs.existsSync(STORAGE_FILE)) {
        const initial = {
            investors: [],
            loans: [],
            expenses: [],
            payroll: [],
            employees: [
                { id: 'emp-1', name: 'Mr Moses Celestine', email: 'mosescelestine@edualliance.com', basicSalary: 85000, allowances: 0, allowancesList: { housing: 0, transport: 0, lunch: 0, wardrobe: 0, education: 0 }, bankName: '', accountNumber: '' },
                { id: 'emp-2', name: 'Mrs Oduola Blessing', email: 'oduolablessing@edualliance.com', basicSalary: 85000, allowances: 0, allowancesList: { housing: 0, transport: 0, lunch: 0, wardrobe: 0, education: 0 }, bankName: '', accountNumber: '' },
                { id: 'emp-3', name: 'Mrs Obebe Margaret', email: 'obebemargaret@edualliance.com', basicSalary: 85000, allowances: 0, allowancesList: { housing: 0, transport: 0, lunch: 0, wardrobe: 0, education: 0 }, bankName: '', accountNumber: '' },
                { id: 'emp-4', name: 'Mr Uchenna Victor Chekwube', email: 'uchennavictor@edualliance.com', basicSalary: 85000, allowances: 0, allowancesList: { housing: 0, transport: 0, lunch: 0, wardrobe: 0, education: 0 }, bankName: '', accountNumber: '' }
            ],
            ledger: []
        };
        try {
            fs.writeFileSync(STORAGE_FILE, JSON.stringify(initial, null, 2), 'utf-8');
            return initial;
        } catch (e) {
            console.error("Failed to initialize storage file:", e);
            return initial;
        }
    }

    try {
        const raw = fs.readFileSync(STORAGE_FILE, 'utf-8');
        return JSON.parse(raw);
    } catch (e) {
        console.error("Failed to read storage file:", e);
        return {};
    }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function writeDiskStorage(data: Record<string, any[]>): void {
    ensureDataDir();
    try {
        fs.writeFileSync(STORAGE_FILE, JSON.stringify(data, null, 2), 'utf-8');
    } catch (e) {
        console.error("Failed to write storage file:", e);
    }
}

const diskData = readDiskStorage();

export const memoryInvestorsStore: any[] = globalStore.__EDU_INVESTORS__ || (globalStore.__EDU_INVESTORS__ = diskData.investors || []);
export const memoryExpensesStore: any[] = globalStore.__EDU_EXPENSES__ || (globalStore.__EDU_EXPENSES__ = diskData.expenses || []);
export const memoryLoansStore: any[] = globalStore.__EDU_LOANS__ || (globalStore.__EDU_LOANS__ = diskData.loans || []);
export const memoryPayrollStore: any[] = globalStore.__EDU_PAYROLL__ || (globalStore.__EDU_PAYROLL__ = diskData.payroll || []);
export const memoryEmployeesStore: any[] = globalStore.__EDU_EMPLOYEES__ || (globalStore.__EDU_EMPLOYEES__ = diskData.employees || []);
export const memoryLedgerStore: any[] = globalStore.__EDU_LEDGER__ || (globalStore.__EDU_LEDGER__ = diskData.ledger || []);

export function saveAllToDisk(): void {
    writeDiskStorage({
        investors: memoryInvestorsStore,
        loans: memoryLoansStore,
        expenses: memoryExpensesStore,
        payroll: memoryPayrollStore,
        employees: memoryEmployeesStore,
        ledger: memoryLedgerStore
    });
}

export function isRealDatabaseConfigured(): boolean {
    const url = process.env.DATABASE_URL;
    if (!url) return false;
    if (url.includes('YOUR-PROJECT-REF') || url.includes('YOUR-PASSWORD') || url.includes('[') || url.includes(']')) {
        return false;
    }
    return true;
}

