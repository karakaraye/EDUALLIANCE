#!/usr/bin/env node
// Prints a password hash for AUTH_PASSWORD_HASH_<ROLE> in .env.
// Usage: node scripts/hash-password.mjs "<new password>"
import { randomBytes, scryptSync } from 'crypto';

const password = process.argv[2];
if (!password) {
    console.error('Usage: node scripts/hash-password.mjs "<new password>"');
    process.exit(1);
}
const salt = randomBytes(16).toString('hex');
console.log(`scrypt$${salt}$${scryptSync(password, salt, 32).toString('hex')}`);
