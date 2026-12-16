/*
 * ############################################################################
 * #  DANGER: THIS DELETES EVERY ROW IN THE DATABASE (loans, payroll, salaries, #
 * #  expenses, investors, ledger, users). IT CANNOT BE UNDONE.                 #
 * #  It runs against whatever DATABASE_URL points at, INCLUDING PRODUCTION.    #
 * ############################################################################
 *
 * Usage (only on a database you mean to wipe):
 *   node scripts/clear-db.mjs --yes-delete-everything
 */
import { PrismaClient } from '@prisma/client';

if (!process.argv.includes('--yes-delete-everything')) {
    console.error('\n!!! scripts/clear-db.mjs DELETES ALL DATA in the database at DATABASE_URL !!!');
    console.error('Refusing to run without the --yes-delete-everything flag.\n');
    process.exit(1);
}

const host = (() => { try { return new URL(process.env.DATABASE_URL || '').host; } catch { return '(unknown)'; } })();
console.warn(`\n!!! WIPING ALL DATA in database at ${host} !!!\n`);

const prisma = new PrismaClient();

async function clearDB() {
    try {
        console.log("Starting DB truncation...");
        await prisma.ledger.deleteMany({});
        await prisma.salary.deleteMany({});
        await prisma.expense.deleteMany({});
        await prisma.payrollPeriod.deleteMany({});
        await prisma.loan.deleteMany({});
        await prisma.investor.deleteMany({});
        await prisma.user.deleteMany({});
        await prisma.department.deleteMany({});
        console.log("✔ Successfully cleared all entries from the database.");
    } catch (error) {
        console.error("Error clearing DB:", error);
    } finally {
        await prisma.$disconnect();
    }
}

clearDB();
