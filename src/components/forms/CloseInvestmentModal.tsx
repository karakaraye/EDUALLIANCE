'use client';

import React, { useState, useEffect } from 'react';
import { round2 } from '@/utils/payroll-utils';

interface CloseInvestmentModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    investor: any | null;
}

export function CloseInvestmentModal({ isOpen, onClose, onSuccess, investor }: CloseInvestmentModalProps) {
    const [refundAmount, setRefundAmount] = useState<number | string>('');
    const [refundDate, setRefundDate] = useState('');
    const [closureNotes, setClosureNotes] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    useEffect(() => {
        if (investor) {
            const today = new Date().toISOString().slice(0, 10);
            setRefundDate(today);

            // Calculate elapsed months since investment date
            const startDate = investor.rawDate ? new Date(investor.rawDate) : new Date(investor.dateInvested);
            const now = new Date();
            const yearDiff = now.getFullYear() - startDate.getFullYear();
            const monthDiff = now.getMonth() - startDate.getMonth();
            const elapsedMonths = Math.max(1, yearDiff * 12 + monthDiff);

            const principal = Number(investor.amountInvested || 0);
            const rate = Number(investor.interestRate || 0) / 100;
            const tenor = Number(investor.tenorMonths || 12);
            
            // Accrued return calculation based on elapsed time vs total tenor
            const monthsToUse = Math.min(elapsedMonths, tenor);
            const accruedInterest = round2(principal * rate * (monthsToUse / 12));
            const suggestedRefund = round2(principal + accruedInterest);

            setRefundAmount(suggestedRefund);
            setClosureNotes(`Investor buyout / contract closure after ${monthsToUse} month(s).`);
            setErrorMessage(null);
        }
    }, [investor]);

    if (!isOpen || !investor) return null;

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(amount);
    };

    const principal = Number(investor.amountInvested || 0);
    const rate = Number(investor.interestRate || 0);
    const tenor = Number(investor.tenorMonths || 12);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMessage(null);

        const numericRefund = Number(refundAmount);
        if (isNaN(numericRefund) || numericRefund < 0) {
            setErrorMessage('Please enter a valid refund amount.');
            return;
        }

        if (!refundDate) {
            setErrorMessage('Please select a valid refund date.');
            return;
        }

        setSubmitting(true);

        try {
            const targetId = encodeURIComponent(String(investor.id || investor.displayId || ''));
            const payload = {
                id: investor.id,
                displayId: investor.displayId,
                investorName: investor.name,
                status: 'CLOSED',
                refundedAmount: numericRefund,
                refundDate,
                closureNotes
            };

            const res = await fetch(`/api/investors/${targetId}/close`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const data = await res.json().catch(() => ({}));

            // Only fall back on a server error. A 4xx (not found, already closed)
            // must be shown, not retried through a route that skips those checks.
            if (res.status >= 500) {
                // Fallback to PUT /api/investors if custom route failed
                const fallbackRes = await fetch('/api/investors', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                const fallbackData = await fallbackRes.json().catch(() => ({}));

                if (fallbackRes.ok && fallbackData.success) {
                    onSuccess();
                    onClose();
                    return;
                }
            }

            if (res.ok && data.success) {
                onSuccess();
                onClose();
            } else {
                setErrorMessage(data.error || 'Failed to close investment.');
            }
        } catch (err: any) {
            console.error('Error closing investment:', err);
            setErrorMessage(err?.message || 'An error occurred while closing the investment.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div 
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200"
            onClick={onClose}
        >
            <div 
                className="bg-panel border border-border-subtle w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden flex flex-col"
                onClick={e => e.stopPropagation()}
            >
                {/* Header */}
                <div className="p-6 border-b border-border-subtle bg-main/40 flex items-center justify-between">
                    <div>
                        <h3 className="text-xl font-black text-strong flex items-center gap-2">
                            <span className="material-symbols-outlined text-amber-400">account_balance_wallet</span>
                            Close Investment & Process Refund
                        </h3>
                        <p className="text-xs text-slate-500 mt-1">
                            Terminate investment contract for <span className="font-bold text-strong">{investor.name}</span> ({investor.displayId})
                        </p>
                    </div>
                    <button 
                        onClick={onClose}
                        className="text-slate-500 hover:text-strong transition-colors p-1 rounded-lg hover:bg-white/5"
                    >
                        <span className="material-symbols-outlined text-[20px]">close</span>
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-6">

                    {errorMessage && (
                        <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-xs font-medium flex items-center gap-2">
                            <span className="material-symbols-outlined text-lg shrink-0">error</span>
                            <span>{errorMessage}</span>
                        </div>
                    )}

                    {/* Summary Cards */}
                    <div className="grid grid-cols-3 gap-3 bg-main/30 border border-border-subtle p-4 rounded-xl">
                        <div>
                            <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest block mb-1">Principal</span>
                            <span className="text-sm font-bold text-strong block">{formatCurrency(principal)}</span>
                        </div>
                        <div>
                            <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest block mb-1">Rate / Tenor</span>
                            <span className="text-sm font-bold text-slate-300 block">{rate}% / {tenor}M</span>
                        </div>
                        <div>
                            <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest block mb-1">Invested On</span>
                            <span className="text-xs font-bold text-slate-400 block">{investor.dateInvested}</span>
                        </div>
                    </div>

                    {/* Money Refunded Input */}
                    <div className="flex flex-col gap-2">
                        <label className="text-xs font-bold text-strong flex justify-between items-center">
                            <span>Money Refunded (₦) *</span>
                            <span className="text-[10px] text-brand-teal font-bold">Input custom or default amount</span>
                        </label>
                        <div className="relative flex items-center">
                            <span className="absolute left-4 text-slate-400 font-bold text-sm">₦</span>
                            <input 
                                type="number"
                                step="0.01"
                                value={refundAmount}
                                onChange={(e) => setRefundAmount(e.target.value)}
                                className="w-full bg-main/60 border border-brand-teal/40 rounded-xl pl-9 pr-4 py-3 text-lg font-black text-strong focus:outline-none focus:border-brand-teal transition-colors"
                                placeholder="0.00"
                                required
                            />
                        </div>
                        <p className="text-[11px] text-slate-500">
                            This amount will be refunded to the investor and logged under company expenses.
                        </p>
                    </div>

                    {/* Refund Date */}
                    <div className="flex flex-col gap-2">
                        <label className="text-xs font-bold text-strong">Refund Date *</label>
                        <input 
                            type="date"
                            value={refundDate}
                            onChange={(e) => setRefundDate(e.target.value)}
                            className="w-full bg-main/50 border border-border-subtle rounded-xl px-4 py-2.5 text-sm text-strong focus:outline-none focus:border-brand-teal transition-colors"
                            required
                        />
                    </div>

                    {/* Notes */}
                    <div className="flex flex-col gap-2">
                        <label className="text-xs font-bold text-strong">Closure Notes / Reason</label>
                        <textarea 
                            rows={3}
                            value={closureNotes}
                            onChange={(e) => setClosureNotes(e.target.value)}
                            className="w-full bg-main/50 border border-border-subtle rounded-xl p-3 text-xs text-strong focus:outline-none focus:border-brand-teal transition-colors"
                            placeholder="Optional notes regarding early exit or settlement terms..."
                        />
                    </div>

                    {/* Footer Actions */}
                    <div className="pt-4 border-t border-border-subtle flex justify-end gap-3">
                        <button 
                            type="button"
                            onClick={onClose}
                            className="px-5 py-2.5 rounded-xl border border-border-subtle text-slate-400 hover:text-strong text-xs font-bold transition-all"
                        >
                            Cancel
                        </button>
                        <button 
                            type="submit"
                            disabled={submitting}
                            className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-strong text-xs font-bold transition-all shadow-lg shadow-amber-900/20 flex items-center gap-2"
                        >
                            {submitting ? (
                                <span className="material-symbols-outlined animate-spin text-[18px]">progress_activity</span>
                            ) : (
                                <span className="material-symbols-outlined text-[18px]">check_circle</span>
                            )}
                            <span>{submitting ? 'Processing...' : 'Confirm Refund & Close Investment'}</span>
                        </button>
                    </div>

                </form>
            </div>
        </div>
    );
}
