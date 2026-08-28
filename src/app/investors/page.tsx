'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { DashboardLayout } from '@/components/DashboardLayout';
import { InvestorModal } from '@/components/forms/InvestorModal';
import { InvestorRepaymentsModal } from '@/components/forms/InvestorRepaymentsModal';
import { CloseInvestmentModal } from '@/components/forms/CloseInvestmentModal';

export default function InvestorsPage() {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [investors, setInvestors] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isRepaymentModalOpen, setIsRepaymentModalOpen] = useState(false);
    const [investorToEdit, setInvestorToEdit] = useState<any>(null);
    const [investorToClose, setInvestorToClose] = useState<any>(null);
    const [viewRefundInvestor, setViewRefundInvestor] = useState<any>(null);
    const [viewDetailsInvestor, setViewDetailsInvestor] = useState<any>(null);
    const [userRole, setUserRole] = useState<string | null>(null);

    const fetchInvestors = () => {
        setLoading(true);
        fetch('/api/investors', { cache: 'no-store' })
            .then(res => res.json())
            .then(data => {
                setInvestors(Array.isArray(data) ? data : []);
                setLoading(false);
            })
            .catch(err => {
                console.error('Failed to fetch investors:', err);
                setInvestors([]);
                setLoading(false);
            });
    };

    useEffect(() => {
        fetchInvestors();
        setUserRole(sessionStorage.getItem('edualliance_role') || 'ADMIN');
    }, []);

    const deleteInvestor = async (id: string) => {
        if (!confirm('Are you sure you want to delete this investor record? This action is permanent.')) return;
        try {
            const res = await fetch(`/api/investors?id=${id}`, { method: 'DELETE' });
            if (res.ok) fetchInvestors();
        } catch (e) {
            console.error('Failed to delete investor', e);
        }
    };

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(amount);
    };

    const activeInvestors = investors.filter(inv => inv.status !== 'CLOSED');
    const closedInvestors = investors.filter(inv => inv.status === 'CLOSED');

    const totalActiveInvested = activeInvestors.reduce((sum, inv) => sum + Number(inv.amountInvested), 0);
    const totalRefunded = closedInvestors.reduce((sum, inv) => sum + Number(inv.refundedAmount || inv.amountInvested || 0), 0);
    const totalExpectedReturn = activeInvestors.reduce((sum, inv) => sum + Number(inv.amountInvested) + (12 * Number(inv.amountInvested) * (Number(inv.interestRate) / 100)), 0);

    return (
        <DashboardLayout>
            <div className="flex flex-col gap-8 relative">

                {/* Investor Full Details View Modal */}
                {viewDetailsInvestor && (
                    <div 
                        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200"
                        onClick={() => setViewDetailsInvestor(null)}
                    >
                        <div 
                            className="bg-panel border border-border-subtle w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] my-auto"
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="p-6 border-b border-border-subtle bg-main/40 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <span className="material-symbols-outlined text-brand-teal">account_balance</span>
                                    <h3 className="text-lg font-black text-strong">Investor Profile & Details</h3>
                                </div>
                                <button onClick={() => setViewDetailsInvestor(null)} className="text-slate-500 hover:text-strong transition-colors p-1 rounded-lg">
                                    <span className="material-symbols-outlined text-[20px]">close</span>
                                </button>
                            </div>

                            <div className="p-6 flex flex-col gap-4 overflow-y-auto custom-scrollbar">
                                <div className="p-4 bg-main/30 border border-border-subtle rounded-xl flex justify-between items-center">
                                    <div>
                                        <span className="text-xs text-slate-500 font-bold uppercase block mb-1">Investor Name</span>
                                        <span className="text-lg font-black text-strong">{viewDetailsInvestor.name}</span>
                                        <span className="text-xs font-mono text-slate-400 block mt-0.5">{viewDetailsInvestor.displayId}</span>
                                    </div>
                                    <span className={`px-2.5 py-1 rounded text-xs font-bold uppercase tracking-widest border ${
                                        viewDetailsInvestor.status === 'CLOSED'
                                            ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                                            : 'bg-primary/10 text-primary border-primary/20'
                                    }`}>
                                        {viewDetailsInvestor.status}
                                    </span>
                                </div>

                                {/* Bank Account Information Card */}
                                <div className="p-4 bg-brand-teal/10 border border-brand-teal/20 rounded-xl flex flex-col gap-3">
                                    <div className="flex items-center gap-2 text-brand-teal text-xs font-black uppercase tracking-wider">
                                        <span className="material-symbols-outlined text-[18px]">account_balance</span>
                                        Bank Account Details
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <span className="text-[10px] font-bold text-slate-400 uppercase block mb-0.5">Bank Name</span>
                                            <span className="text-sm font-bold text-strong">{viewDetailsInvestor.bankName || 'Not Provided'}</span>
                                        </div>
                                        <div>
                                            <span className="text-[10px] font-bold text-slate-400 uppercase block mb-0.5">Account Number</span>
                                            <span className="text-sm font-mono font-bold text-brand-teal">{viewDetailsInvestor.accountNumber || 'Not Provided'}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Financial Details */}
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="p-4 bg-main/20 border border-border-subtle rounded-xl">
                                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Capital Invested</span>
                                        <span className="text-base font-black text-strong">{formatCurrency(Number(viewDetailsInvestor.amountInvested))}</span>
                                    </div>
                                    <div className="p-4 bg-main/20 border border-border-subtle rounded-xl">
                                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Expected Return</span>
                                        <span className="text-base font-black text-brand-teal">
                                            {formatCurrency(Number(viewDetailsInvestor.amountInvested) + (12 * Number(viewDetailsInvestor.amountInvested) * (Number(viewDetailsInvestor.interestRate) / 100)))}
                                        </span>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div className="p-4 bg-main/20 border border-border-subtle rounded-xl">
                                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Interest Rate</span>
                                        <span className="text-sm font-bold text-strong">{viewDetailsInvestor.interestRate}% monthly</span>
                                    </div>
                                    <div className="p-4 bg-main/20 border border-border-subtle rounded-xl">
                                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Tenor</span>
                                        <span className="text-sm font-bold text-strong">{viewDetailsInvestor.tenorMonths || 12} Months</span>
                                    </div>
                                </div>

                                {/* Contact Details */}
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="p-4 bg-main/20 border border-border-subtle rounded-xl">
                                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Phone Number</span>
                                        <span className="text-xs font-bold text-slate-300">{viewDetailsInvestor.phone || 'Not Provided'}</span>
                                    </div>
                                    <div className="p-4 bg-main/20 border border-border-subtle rounded-xl">
                                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Date Invested</span>
                                        <span className="text-xs font-bold text-slate-300">{viewDetailsInvestor.dateInvested}</span>
                                    </div>
                                </div>

                                {viewDetailsInvestor.address && (
                                    <div className="p-4 bg-main/20 border border-border-subtle rounded-xl flex flex-col gap-1">
                                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Investor Address</span>
                                        <span className="text-xs text-slate-300">{viewDetailsInvestor.address}</span>
                                    </div>
                                )}
                            </div>

                            <div className="p-4 border-t border-border-subtle bg-main/40 flex justify-between items-center">
                                <Link 
                                    href={`/investors/${viewDetailsInvestor.id}/certificate`}
                                    className="px-4 py-2 rounded-xl bg-teal-500/10 hover:bg-teal-500/20 text-teal-400 text-xs font-bold transition-all flex items-center gap-1.5"
                                >
                                    <span className="material-symbols-outlined text-[16px]">verified</span> View Certificate
                                </Link>
                                <button onClick={() => setViewDetailsInvestor(null)} className="px-5 py-2 rounded-xl bg-surface hover:bg-white/5 text-slate-300 text-xs font-bold transition-all">
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Refund View Modal for Closed Investments */}
                {viewRefundInvestor && (
                    <div 
                        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200"
                        onClick={() => setViewRefundInvestor(null)}
                    >
                        <div 
                            className="bg-panel border border-border-subtle w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col"
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="p-6 border-b border-border-subtle bg-main/40 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <span className="material-symbols-outlined text-amber-400">check_circle</span>
                                    <h3 className="text-lg font-black text-strong">Investment Closure Details</h3>
                                </div>
                                <button onClick={() => setViewRefundInvestor(null)} className="text-slate-500 hover:text-strong transition-colors p-1 rounded-lg">
                                    <span className="material-symbols-outlined text-[20px]">close</span>
                                </button>
                            </div>
                            <div className="p-6 flex flex-col gap-4">
                                <div className="p-4 bg-main/30 border border-border-subtle rounded-xl flex justify-between items-center">
                                    <div>
                                        <span className="text-xs text-slate-500 font-bold uppercase block mb-1">Investor</span>
                                        <span className="text-base font-bold text-strong">{viewRefundInvestor.name} ({viewRefundInvestor.displayId})</span>
                                    </div>
                                    <span className="px-2.5 py-1 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 text-xs font-bold uppercase tracking-widest">
                                        CLOSED
                                    </span>
                                </div>

                                {/* Bank Account details in closed view */}
                                {(viewRefundInvestor.bankName || viewRefundInvestor.accountNumber) && (
                                    <div className="p-4 bg-main/20 border border-border-subtle rounded-xl grid grid-cols-2 gap-4">
                                        <div>
                                            <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Bank Name</span>
                                            <span className="text-xs font-bold text-slate-300">{viewRefundInvestor.bankName || 'N/A'}</span>
                                        </div>
                                        <div>
                                            <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Account Number</span>
                                            <span className="text-xs font-mono font-bold text-brand-teal">{viewRefundInvestor.accountNumber || 'N/A'}</span>
                                        </div>
                                    </div>
                                )}

                                <div className="grid grid-cols-2 gap-4">
                                    <div className="p-4 bg-main/20 border border-border-subtle rounded-xl">
                                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Original Capital</span>
                                        <span className="text-sm font-bold text-strong">{formatCurrency(Number(viewRefundInvestor.amountInvested))}</span>
                                    </div>
                                    <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-xl">
                                        <span className="text-[10px] font-black text-amber-400 uppercase tracking-widest block mb-1">Total Money Refunded</span>
                                        <span className="text-base font-black text-amber-400">{formatCurrency(Number(viewRefundInvestor.refundedAmount || viewRefundInvestor.amountInvested))}</span>
                                    </div>
                                </div>

                                <div className="p-4 bg-main/20 border border-border-subtle rounded-xl flex flex-col gap-1">
                                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Refund / Settlement Date</span>
                                    <span className="text-xs font-bold text-slate-300">{viewRefundInvestor.refundDate || 'N/A'}</span>
                                </div>

                                {viewRefundInvestor.closureNotes && (
                                    <div className="p-4 bg-main/20 border border-border-subtle rounded-xl flex flex-col gap-1">
                                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Closure Notes</span>
                                        <p className="text-xs text-slate-300 leading-relaxed">{viewRefundInvestor.closureNotes}</p>
                                    </div>
                                )}
                            </div>
                            <div className="p-4 border-t border-border-subtle bg-main/40 flex justify-end">
                                <button onClick={() => setViewRefundInvestor(null)} className="px-5 py-2 rounded-xl bg-surface hover:bg-white/5 text-slate-300 text-xs font-bold transition-all">
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                <InvestorModal
                    isOpen={isModalOpen || !!investorToEdit}
                    onClose={() => { setIsModalOpen(false); setInvestorToEdit(null); }}
                    onSuccess={fetchInvestors}
                    investor={investorToEdit}
                />

                <InvestorRepaymentsModal
                    isOpen={isRepaymentModalOpen}
                    onClose={() => setIsRepaymentModalOpen(false)}
                    investors={investors}
                />

                <CloseInvestmentModal
                    isOpen={!!investorToClose}
                    onClose={() => setInvestorToClose(null)}
                    onSuccess={fetchInvestors}
                    investor={investorToClose}
                />

                {/* Header */}
                <div className="flex items-center justify-between">
                    <div>
                        <div className="flex items-center gap-2 text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">
                            <span>Portfolio</span>
                            <span className="material-symbols-outlined text-[10px]">chevron_right</span>
                            <span>Funding</span>
                        </div>
                        <h1 className="text-3xl font-black text-strong tracking-tight">Investor Roster</h1>
                        <p className="text-slate-500 text-sm mt-1">Manage external capital providers, track active capital, process refunds, and close investments.</p>
                    </div>
                    <div className="flex gap-3">
                        <button
                            onClick={() => setIsRepaymentModalOpen(true)}
                            className="flex items-center gap-2 px-5 py-2.5 rounded-lg border border-purple-500/30 text-purple-400 hover:bg-purple-500/10 text-xs font-bold transition-all"
                        >
                            <span className="material-symbols-outlined text-[18px]">calendar_month</span> Monthly Repayment
                        </button>
                        <button
                            onClick={() => setIsModalOpen(true)}
                            className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-primary to-brand-teal hover:opacity-90 text-strong text-xs font-bold transition-all shadow-lg shadow-primary/20"
                        >
                            <span className="material-symbols-outlined text-[18px]">add_notes</span> Add Investor
                        </button>
                    </div>
                </div>

                {/* KPIs */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                    <div className="bg-panel border border-border-subtle rounded-2xl p-6 relative overflow-hidden">
                        <span className="text-[10px] font-black text-brand-teal uppercase tracking-widest block mb-2">Active Capital</span>
                        <div className="flex items-baseline gap-2">
                            <h3 className="text-2xl font-black text-strong">{loading ? '...' : formatCurrency(totalActiveInvested)}</h3>
                        </div>
                    </div>
                    <div className="bg-panel border border-border-subtle rounded-2xl p-6 relative overflow-hidden">
                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-2">Active Investors</span>
                        <div className="flex items-baseline gap-2">
                            <h3 className="text-2xl font-black text-strong">{loading ? '...' : activeInvestors.length}</h3>
                            <span className="text-[10px] font-bold text-slate-500">Entities</span>
                        </div>
                    </div>
                    <div className="bg-panel border border-border-subtle rounded-2xl p-6 relative overflow-hidden">
                        <span className="text-[10px] font-black text-amber-400 uppercase tracking-widest block mb-2">Total Refunded & Closed</span>
                        <div className="flex items-baseline gap-2">
                            <h3 className="text-2xl font-black text-amber-400">{loading ? '...' : formatCurrency(totalRefunded)}</h3>
                        </div>
                    </div>
                    <div className="bg-panel border border-border-subtle rounded-2xl p-6 relative overflow-hidden">
                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-2">Proj. Interest Payouts</span>
                        <div className="flex items-baseline gap-2">
                            <h3 className="text-2xl font-black text-strong">{loading ? '...' : formatCurrency(totalExpectedReturn)}</h3>
                        </div>
                    </div>
                </div>

                {/* Table */}
                <div className="bg-panel border border-border-subtle rounded-2xl overflow-hidden min-h-[400px]">
                    <div className="p-6 border-b border-border-subtle flex justify-between items-center bg-main/20">
                        <h3 className="text-base font-bold text-strong">Investor Directory</h3>
                        <div className="flex gap-2">
                            <button className="text-slate-500 hover:text-strong transition-colors"><span className="material-symbols-outlined">search</span></button>
                        </div>
                    </div>

                    {loading ? (
                        <div className="flex justify-center items-center py-20 text-brand-teal">
                            <span className="material-symbols-outlined animate-spin text-4xl">refresh</span>
                        </div>
                    ) : (
                        <div className="overflow-x-auto w-full max-w-[100vw]">
                            <table className="w-full min-w-max text-left border-collapse">
                                <thead>
                                    <tr className="bg-main/40 border-b border-border-subtle">
                                        <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">ID</th>
                                        <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Investor Name</th>
                                        <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Bank Details</th>
                                        <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Amount Invested</th>
                                        <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Fixed Rate</th>
                                        <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Expected Return</th>
                                        <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Date Invested</th>
                                        <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Status</th>
                                        <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border-subtle">
                                    {investors.length === 0 ? (
                                        <tr>
                                            <td colSpan={9} className="px-6 py-8 text-center text-slate-500 text-sm font-bold">
                                                No investors have been added to the system yet.
                                            </td>
                                        </tr>
                                    ) : (
                                        investors.map((inv) => (
                                            <tr 
                                                key={inv.id} 
                                                onClick={() => setViewDetailsInvestor(inv)}
                                                className="hover:bg-white/[0.02] transition-colors cursor-pointer group"
                                            >
                                                <td className="px-6 py-4 text-xs font-mono text-slate-500">{inv.displayId}</td>
                                                <td className="px-6 py-4 text-sm font-bold text-strong flex items-center gap-2">
                                                    <div className="size-8 rounded-full bg-brand-teal/10 flex items-center justify-center text-brand-teal text-xs font-bold uppercase ring-1 ring-brand-teal/20">
                                                        {inv.name.charAt(0)}
                                                    </div>
                                                    {inv.name}
                                                </td>
                                                <td className="px-6 py-4">
                                                    <div className="text-xs font-bold text-strong">{inv.bankName || <span className="text-slate-600 font-normal italic">N/A</span>}</div>
                                                    <div className="text-[11px] font-mono text-brand-teal">{inv.accountNumber || ''}</div>
                                                </td>
                                                <td className="px-6 py-4 text-sm font-black text-strong">{formatCurrency(inv.amountInvested)}</td>
                                                <td className="px-6 py-4 text-xs font-bold text-slate-400">{inv.interestRate}%</td>
                                                <td className="px-6 py-4 text-sm font-bold text-brand-teal">
                                                    {formatCurrency(Number(inv.amountInvested) + (12 * Number(inv.amountInvested) * (Number(inv.interestRate) / 100)))}
                                                </td>
                                                <td className="px-6 py-4 text-xs text-slate-500">{inv.dateInvested}</td>
                                                <td className="px-6 py-4">
                                                    <span className={`px-2 py-1 rounded-sm text-[10px] font-bold uppercase tracking-widest border ${
                                                        inv.status === 'CLOSED' 
                                                            ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' 
                                                            : 'bg-primary/10 text-primary border-primary/20'
                                                    }`}>
                                                        {inv.status}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 text-right">
                                                    {userRole === 'ADMIN' && (
                                                        <div className="flex justify-end items-center gap-2">
                                                            <button 
                                                                onClick={(e) => { e.stopPropagation(); setViewDetailsInvestor(inv); }}
                                                                className="size-8 rounded bg-teal-500/10 text-teal-400 hover:bg-teal-500/20 flex items-center justify-center transition-colors"
                                                                title="View Investor Details"
                                                            >
                                                                <span className="material-symbols-outlined text-[16px]">visibility</span>
                                                            </button>
                                                            <Link 
                                                                href={`/investors/${inv.id}/certificate`}
                                                                className="size-8 rounded bg-teal-500/10 text-teal-500 hover:bg-teal-500/20 flex items-center justify-center transition-colors"
                                                                title="View Certificate"
                                                                onClick={(e) => e.stopPropagation()}
                                                            >
                                                                <span className="material-symbols-outlined text-[16px]">verified</span>
                                                            </Link>
                                                            {inv.status !== 'CLOSED' ? (
                                                                <button 
                                                                    onClick={(e) => { e.stopPropagation(); setInvestorToClose(inv); }}
                                                                    className="size-8 rounded bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 flex items-center justify-center transition-colors"
                                                                    title="Refund & Close Investment"
                                                                >
                                                                    <span className="material-symbols-outlined text-[16px]">account_balance_wallet</span>
                                                                </button>
                                                            ) : (
                                                                <button 
                                                                    onClick={(e) => { e.stopPropagation(); setViewRefundInvestor(inv); }}
                                                                    className="size-8 rounded bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 flex items-center justify-center transition-colors"
                                                                    title="View Refund Details"
                                                                >
                                                                    <span className="material-symbols-outlined text-[16px]">info</span>
                                                                </button>
                                                            )}
                                                            <button 
                                                                onClick={(e) => { e.stopPropagation(); setInvestorToEdit(inv); }}
                                                                className="size-8 rounded bg-blue-500/10 text-blue-500 hover:bg-blue-500/20 flex items-center justify-center transition-colors"
                                                                title="Edit Investor"
                                                            >
                                                                <span className="material-symbols-outlined text-[16px]">edit</span>
                                                            </button>
                                                            <button 
                                                                onClick={(e) => { e.stopPropagation(); deleteInvestor(inv.id); }}
                                                                className="size-8 rounded bg-red-500/10 text-red-500 hover:bg-red-500/20 flex items-center justify-center transition-colors"
                                                                title="Delete Investor"
                                                            >
                                                                <span className="material-symbols-outlined text-[16px]">delete</span>
                                                            </button>
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </DashboardLayout>
    );
}

