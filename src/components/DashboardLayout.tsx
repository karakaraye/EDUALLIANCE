'use client';

import React, { useEffect, useState } from 'react';
import { Navigation } from './Navigation';
import { Footer } from './Footer';

export const DashboardLayout = ({ children }: { children: React.ReactNode }) => {
    const [authorized, setAuthorized] = useState(false);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            localStorage.removeItem('edualliance_loans');
            localStorage.removeItem('edualliance_investors');
            localStorage.removeItem('edualliance_expenses');
            localStorage.removeItem('edualliance_payroll');
        }

        // Access is enforced server-side by src/proxy.ts. Here we only read the
        // signed-in role from the session (httpOnly cookie) for navigation and UI.
        fetch('/api/auth/session', { cache: 'no-store' })
            .then(res => (res.ok ? res.json() : null))
            .then(session => {
                const role: string | undefined = session?.role;
                if (!role) {
                    localStorage.removeItem('edualliance_role');
                    sessionStorage.removeItem('edualliance_role');
                    window.location.href = '/';
                    return;
                }
                // Keep the UI's cached role in step with the session
                localStorage.setItem('edualliance_role', role);
                sessionStorage.setItem('edualliance_role', role);

                const path = window.location.pathname;
                const allowed =
                    role === 'ADMIN' ||
                    (role === 'LOANS' && path.startsWith('/loans')) ||
                    (role === 'INVESTORS' && path.startsWith('/investors')) ||
                    (role === 'FINANCE' && (path.startsWith('/expenses') || path.startsWith('/payroll')));

                if (allowed) {
                    setAuthorized(true);
                } else {
                    window.location.href = session.home || '/';
                }
            })
            .catch(() => { window.location.href = '/'; });
    }, []);

    if (!authorized) return null;

    return (
        <div className="bg-surface text-slate-300 min-h-screen font-display flex flex-col overflow-x-hidden w-full">
            <Navigation />
            <main className="flex-1 px-3 sm:px-6 lg:px-10 py-4 sm:py-6 lg:py-10 w-full max-w-[1920px] mx-auto animate-in fade-in duration-500 overflow-x-hidden">
                {children}
            </main>
            <Footer />
        </div>
    );
};
