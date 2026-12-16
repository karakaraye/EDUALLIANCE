# EDUALLIANCE FINANCIAL MANAGEMENT SYSTEM

A web-based financial system for a loan-focused organization: loans, payroll, expenses, investors and reports. Currency is NGN.

## Features

### 1. Unified Dashboard
- **Real-time stats**: outflows, repayments and active employees at a glance.
- **Unified ledger**: transactions from loans, payroll, expenses and investors in one view.

### 2. Loan Management
- Monthly repayment schedule with interest and a one-off processing fee.
- Status tracking (Active, Overdue, Paid Full), computed on the server.

### 3. Payroll
- Allowances plus manually entered pension and PAYE per employee.
- Monthly batches with approve, edit, print and delete.

### 4. Expenses
- Categorized operating costs with an approve/reject flow.

### 5. Investors
- Monthly profit payouts over each investor's tenor; principal is returned when the investment is closed.

## Technical Stack
- **Framework**: Next.js 16 (App Router), React 19, TypeScript.
- **Styling**: Tailwind CSS 3.
- **Database**: PostgreSQL (Supabase) with Prisma 5.
- **Auth**: server-checked role passwords and a signed httpOnly session cookie; `src/proxy.ts` enforces role access on every page and `/api/*` route.

## Roles and sign-in

| Role | Access | Default password |
| --- | --- | --- |
| ADMIN | everything | `admin123` |
| LOANS | loans | `loans123` |
| INVESTORS | investors | `investors123` |
| FINANCE | expenses and payroll | `finance123` |

Passwords are checked on the server. To change one, generate a hash and set it in `.env`:

```bash
node scripts/hash-password.mjs "new password"
```

Then set `AUTH_PASSWORD_HASH_<ROLE>` to the printed value. Optionally set `SESSION_SECRET` (for example `openssl rand -hex 32`); without it the session signing key is derived from `DATABASE_URL`. See `.env.example`.

## Getting started

1. **Install dependencies** (this also runs `prisma generate`):
   ```bash
   npm install
   ```

2. **Environment**: copy `.env.example` to `.env` and fill in both database URLs from Supabase (Project Settings → Database → Connection string):
   - `DATABASE_URL`: transaction-mode pooler (port 6543, `?pgbouncer=true`), used by the app.
   - `DIRECT_URL`: session-mode pooler or direct connection (port 5432), used by Prisma migrations.

3. **Database schema** (migrations live in `prisma/migrations`):
   - **New, empty database**:
     ```bash
     npx prisma migrate deploy
     ```
   - **Existing database created earlier with `prisma db push`** (no `_prisma_migrations` table yet): mark the baseline as already applied once, then deploy the rest:
     ```bash
     npx prisma migrate resolve --applied 0_init
     ```
     ```bash
     npx prisma migrate deploy
     ```

4. **Run the development server**:
   ```bash
   npm run dev
   ```

Open [http://localhost:3000](http://localhost:3000) and sign in with a role.

## Scripts

- `npm run lint`: ESLint (flat config from `eslint-config-next`).
- `npm run build` / `npm start`: production build and server.
- `scripts/clear-db.mjs`: **deletes all data** in the database at `DATABASE_URL`; refuses to run without `--yes-delete-everything`.
- `scripts/apply-theme.js`: one-off theme class migration (already applied).

## Architecture
A modular monolith: each module (loans, payroll, expenses, investors) has its own API routes under `src/app/api`, sharing one Postgres database and a central `Ledger` table for auditing.
