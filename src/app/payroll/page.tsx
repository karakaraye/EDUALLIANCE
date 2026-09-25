'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { DashboardLayout } from '@/components/DashboardLayout';

export default function PayrollPage() {
    const [payrolls, setPayrolls] = useState<any[]>([]);
    const [isMounted, setIsMounted] = useState(false);
    const [loading, setLoading] = useState(true);
    const [approvingId, setApprovingId] = useState<string | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [selectedRunDetails, setSelectedRunDetails] = useState<any | null>(null);
    const [loadingDetails, setLoadingDetails] = useState(false);

    useEffect(() => {
        setIsMounted(true);
        fetchPayrolls();
    }, []);

    const fetchPayrolls = async () => {
        try {
            const res = await fetch('/api/payroll');
            const data = await res.json();
            setPayrolls(Array.isArray(data) ? data : []);
            setLoading(false);
        } catch (err) {
            console.error('Failed to fetch payrolls', err);
            setLoading(false);
        }
    };

    const handleApprove = async (id: string) => {
        setApprovingId(id);
        try {
            const res = await fetch(`/api/payroll/${id}/approve`, { method: 'PATCH' });
            if (res.ok) {
                await fetchPayrolls();
                if (selectedRunDetails && selectedRunDetails.id === id) {
                    setSelectedRunDetails((prev: any) => prev ? { ...prev, status: 'PAID' } : null);
                }
            } else {
                console.error('Approval failed');
            }
        } catch (e) {
            console.error('Error approving payload:', e);
        } finally {
            setApprovingId(null);
        }
    };

    const handleDeleteDraft = async (id: string, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        if (!confirm(`Are you sure you want to delete this payroll draft (${id.substring(0, 8).toUpperCase()})? This action cannot be undone.`)) {
            return;
        }

        setDeletingId(id);
        try {
            const res = await fetch(`/api/payroll/${id}`, { method: 'DELETE' });
            if (res.ok) {
                if (selectedRunDetails && selectedRunDetails.id === id) {
                    setSelectedRunDetails(null);
                }
                await fetchPayrolls();
            } else {
                alert('Failed to delete payroll draft.');
            }
        } catch (err) {
            console.error('Error deleting draft:', err);
            alert('An error occurred while deleting the payroll draft.');
        } finally {
            setDeletingId(null);
        }
    };

    const handleViewDraft = async (run: any, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        setLoadingDetails(true);
        setSelectedRunDetails(null);

        try {
            const res = await fetch(`/api/payroll/${run.id}`);
            if (res.ok) {
                const apiData = await res.json();
                setSelectedRunDetails(apiData);
            } else {
                setSelectedRunDetails(run);
            }
        } catch (err) {
            console.error('Error fetching payroll details from Supabase:', err);
            setSelectedRunDetails(run);
        } finally {
            setLoadingDetails(false);
        }
    };

    const formatCurrency = (amount: number) => {
        if (amount >= 1000000) return `₦${(amount / 1000000).toFixed(2)}M`;
        return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(amount);
    };

    const formatCurrencyFull = (amount: number) => {
        return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(amount);
    };

    // Calculate Dynamic KPIs
    const processedRuns = payrolls.filter((p: any) => p.status === 'PAID');
    const totalPayrollYTD = processedRuns.reduce((sum: number, p: any) => sum + Number(p.amount), 0);
    const activeEmployees = processedRuns.length > 0 ? processedRuns[0].employees : 0;
    const pendingApprovals = payrolls.filter((p: any) => p.status !== 'PAID').length;

    if (!isMounted) return null;

    // Derived modal stats
    const modalDetails = selectedRunDetails?.details || [];
    const totalModalBasic = modalDetails.reduce((s: number, e: any) => s + Number(e.baseSalary || 0), 0);
    const totalModalAllowances = modalDetails.reduce((s: number, e: any) => {
        const allowObj = e.allowancesList || {};
        return s + Number(Object.values(allowObj).reduce((a: any, b: any) => Number(a) + Number(b), 0));
    }, 0);
    const totalModalDeductions = modalDetails.reduce((s: number, e: any) => s + Number(e.breakdown?.totalDeductions || 0), 0);
    const totalModalNet = modalDetails.reduce((s: number, e: any) => s + Number(e.breakdown?.net || 0), 0) || selectedRunDetails?.amount || 0;

    return (
        <DashboardLayout>
            <div className="flex flex-col gap-8 relative">

                {/* Draft Details Modal */}
                {(selectedRunDetails || loadingDetails) && (
                    <div 
                        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200"
                        onClick={() => { setSelectedRunDetails(null); setLoadingDetails(false); }}
                    >
                        <div 
                            className="bg-panel border border-border-subtle w-full max-w-5xl max-h-[90vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col"
                            onClick={e => e.stopPropagation()}
                        >
                            {/* Modal Header */}
                            <div className="p-6 border-b border-border-subtle bg-main/40 flex items-center justify-between">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-xl font-black text-strong">Payroll Draft Breakdown</h3>
                                        {selectedRunDetails && (
                                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-widest border ${
                                                selectedRunDetails.status === 'PAID' 
                                                    ? 'bg-brand-teal/10 text-brand-teal border-brand-teal/20' 
                                                    : 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20'
                                            }`}>
                                                {selectedRunDetails.status}
                                            </span>
                                        )}
                                    </div>
                                    {selectedRunDetails && (
                                        <p className="text-xs text-slate-500 mt-1 font-mono">
                                            Batch ID: {selectedRunDetails.id.substring(0, 8).toUpperCase()} | Month: {selectedRunDetails.month || selectedRunDetails.date}
                                        </p>
                                    )}
                                </div>
                                <button 
                                    onClick={() => { setSelectedRunDetails(null); setLoadingDetails(false); }}
                                    className="text-slate-500 hover:text-strong transition-colors p-1 rounded-lg hover:bg-white/5"
                                >
                                    <span className="material-symbols-outlined text-[20px]">close</span>
                                </button>
                            </div>

                            {/* Modal Content */}
                            {loadingDetails ? (
                                <div className="p-20 flex flex-col items-center justify-center gap-3 text-brand-teal">
                                    <span className="material-symbols-outlined animate-spin text-4xl">progress_activity</span>
                                    <span className="text-xs font-bold text-slate-400">Loading payroll draft breakdown...</span>
                                </div>
                            ) : (
                                <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-6">
                                    
                                    {/* Stats Cards */}
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                        <div className="bg-main/30 border border-border-subtle p-4 rounded-xl">
                                            <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Total Basic</span>
                                            <h4 className="text-strong font-bold text-base">{formatCurrencyFull(totalModalBasic)}</h4>
                                        </div>
                                        <div className="bg-main/30 border border-green-500/20 p-4 rounded-xl">
                                            <span className="text-[10px] font-black text-green-400 uppercase tracking-widest block mb-1">Total Allowances</span>
                                            <h4 className="text-strong font-bold text-base">{formatCurrencyFull(totalModalAllowances)}</h4>
                                        </div>
                                        <div className="bg-main/30 border border-red-500/20 p-4 rounded-xl">
                                            <span className="text-[10px] font-black text-red-500 uppercase tracking-widest block mb-1">Total Deductions</span>
                                            <h4 className="text-strong font-bold text-base">{formatCurrencyFull(totalModalDeductions)}</h4>
                                        </div>
                                        <div className="bg-gradient-to-br from-panel to-[#0a0c10] border border-brand-teal/30 p-4 rounded-xl">
                                            <span className="text-[10px] font-black text-brand-teal uppercase tracking-widest block mb-1">Net Batch Payout</span>
                                            <h4 className="text-strong font-black text-lg text-brand-teal">{formatCurrencyFull(totalModalNet)}</h4>
                                        </div>
                                    </div>

                                    {/* Employee List Table */}
                                    <div className="border border-border-subtle rounded-xl overflow-hidden bg-main/20">
                                        <div className="px-5 py-3 border-b border-border-subtle bg-main/40 flex justify-between items-center">
                                            <h4 className="text-xs font-bold text-strong uppercase tracking-wider">Employee Roster ({modalDetails.length} Staff)</h4>
                                        </div>
                                        {modalDetails.length === 0 ? (
                                            <div className="p-8 text-center text-slate-500 text-xs font-bold">
                                                No detailed employee records found for this draft batch.
                                            </div>
                                        ) : (
                                            <div className="overflow-x-auto">
                                                <table className="w-full text-left border-collapse">
                                                    <thead>
                                                        <tr className="bg-main/60 border-b border-border-subtle">
                                                            <th className="px-4 py-3 text-[10px] font-black text-slate-500 uppercase tracking-widest">Employee</th>
                                                            <th className="px-4 py-3 text-[10px] font-black text-slate-500 uppercase tracking-widest">Basic</th>
                                                            <th className="px-4 py-3 text-[10px] font-black text-slate-500 uppercase tracking-widest">Allowances</th>
                                                            <th className="px-4 py-3 text-[10px] font-black text-slate-500 uppercase tracking-widest">Deductions</th>
                                                            <th className="px-4 py-3 text-[10px] font-black text-slate-500 uppercase tracking-widest text-right">Net Take-Home</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-border-subtle text-xs">
                                                        {modalDetails.map((emp: any, idx: number) => {
                                                            const allowObj = emp.allowancesList || {};
                                                            const allowArr = Object.entries(allowObj).filter(([, v]) => Number(v) > 0);
                                                            
                                                            return (
                                                                <tr key={idx} className="hover:bg-white/[0.02]">
                                                                    <td className="px-4 py-3">
                                                                        <div className="font-bold text-strong">{emp.employeeName}</div>
                                                                        <div className="text-[10px] font-mono text-slate-500">
                                                                            {emp.bankName || 'N/A'} - {emp.accountNumber || 'N/A'}
                                                                        </div>
                                                                    </td>
                                                                    <td className="px-4 py-3 font-mono text-slate-300">{formatCurrencyFull(emp.baseSalary || 0)}</td>
                                                                    <td className="px-4 py-3 text-[10px]">
                                                                        {allowArr.length > 0 ? (
                                                                            <div className="flex flex-col gap-0.5 text-slate-400">
                                                                                {allowArr.map(([k, v]) => (
                                                                                    <span key={k} className="capitalize">{k}: {formatCurrencyFull(Number(v))}</span>
                                                                                ))}
                                                                            </div>
                                                                        ) : (
                                                                            <span className="text-slate-500 italic">None</span>
                                                                        )}
                                                                    </td>
                                                                    <td className="px-4 py-3 font-mono text-red-400">
                                                                        -{formatCurrencyFull(emp.breakdown?.totalDeductions || 0)}
                                                                    </td>
                                                                    <td className="px-4 py-3 font-mono font-bold text-brand-teal text-right">
                                                                        {formatCurrencyFull(emp.breakdown?.net || 0)}
                                                                    </td>
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </div>

                                </div>
                            )}

                            {/* Modal Footer */}
                            {selectedRunDetails && (
                                <div className="p-4 border-t border-border-subtle bg-main/40 flex items-center justify-between">
                                    <div className="flex gap-2">
                                        <Link href={`/payroll/${selectedRunDetails.id}/print`} target="_blank">
                                            <button className="px-4 py-2 rounded-lg border border-border-subtle hover:bg-white/5 text-slate-300 text-xs font-bold transition-all flex items-center gap-1.5">
                                                <span className="material-symbols-outlined text-[16px]">print</span> Print Record Packet
                                            </button>
                                        </Link>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <Link href={`/payroll/${selectedRunDetails.id}/edit`}>
                                            <button className="px-4 py-2 rounded-lg bg-primary/10 border border-primary/30 hover:bg-primary/20 text-primary text-xs font-bold transition-all flex items-center gap-1.5">
                                                <span className="material-symbols-outlined text-[16px]">edit</span> Edit Payroll
                                            </button>
                                        </Link>
                                        {selectedRunDetails.status !== 'PAID' && (
                                            <>
                                                <button
                                                    onClick={(e) => handleDeleteDraft(selectedRunDetails.id, e)}
                                                    disabled={deletingId === selectedRunDetails.id}
                                                    className="px-4 py-2 rounded-lg bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 text-red-400 text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50"
                                                >
                                                    <span className="material-symbols-outlined text-[16px]">delete</span> Delete Draft
                                                </button>
                                                <button
                                                    onClick={() => handleApprove(selectedRunDetails.id)}
                                                    disabled={approvingId === selectedRunDetails.id}
                                                    className="px-5 py-2 rounded-lg bg-brand-teal hover:bg-brand-teal/80 text-strong text-xs font-bold transition-all shadow-lg shadow-brand-teal/20 flex items-center gap-1.5 disabled:opacity-50"
                                                >
                                                    <span className="material-symbols-outlined text-[16px]">check_circle</span>
                                                    {approvingId === selectedRunDetails.id ? 'Approving...' : 'Approve Payroll'}
                                                </button>
                                            </>
                                        )}
                                        <button 
                                            onClick={() => { setSelectedRunDetails(null); setLoadingDetails(false); }}
                                            className="px-4 py-2 rounded-lg border border-border-subtle text-slate-400 hover:text-strong text-xs font-bold transition-all"
                                        >
                                            Close
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Header */}
                <div className="flex items-center justify-between">
                    <div>
                        <div className="flex items-center gap-2 text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">
                            <span>Modules</span>
                            <span className="material-symbols-outlined text-[10px]">chevron_right</span>
                            <span>HR</span>
                        </div>
                        <h1 className="text-3xl font-black text-strong tracking-tight">Payroll Management</h1>
                        <p className="text-slate-500 text-sm mt-1">Manage staff salaries, allowances, and approve batch disbursements.</p>
                    </div>
                    <Link href="/payroll/run">
                        <button className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand-teal hover:bg-brand-teal/80 text-strong text-xs font-bold transition-all shadow-lg shadow-brand-teal/20">
                            <span className="material-symbols-outlined text-[18px]">add</span> Draft New Payroll
                        </button>
                    </Link>
                </div>

                {/* KPI Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="bg-panel border border-border-subtle rounded-2xl p-6 relative overflow-hidden">
                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-2">Total Paid (YTD)</span>
                        <div className="flex items-baseline gap-2">
                            <h3 className="text-3xl font-black text-strong">{loading ? '...' : formatCurrency(totalPayrollYTD)}</h3>
                            <span className="text-[10px] font-bold text-slate-500">From DB</span>
                        </div>
                    </div>
                    <div className="bg-panel border border-border-subtle rounded-2xl p-6 relative overflow-hidden">
                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-2">Active Employees</span>
                        <div className="flex items-baseline gap-2">
                            <h3 className="text-3xl font-black text-strong">{loading ? '...' : activeEmployees}</h3>
                            <span className="text-[10px] font-bold text-brand-teal">Latest Run</span>
                        </div>
                    </div>
                    <div className="bg-panel border border-border-subtle rounded-2xl p-6 relative overflow-hidden">
                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-2">Pending Approvals</span>
                        <div className="flex items-baseline gap-2">
                            <h3 className="text-3xl font-black text-strong">{loading ? '...' : pendingApprovals}</h3>
                            <span className="text-[10px] font-bold text-yellow-500">Awaiting Signature</span>
                        </div>
                    </div>
                </div>

                {/* Table */}
                <div className="bg-panel border border-border-subtle rounded-2xl overflow-hidden">
                    <div className="p-6 border-b border-border-subtle flex justify-between items-center bg-main/20">
                        <h3 className="text-base font-bold text-strong">Payroll Runs</h3>
                        <button className="text-slate-500 hover:text-strong transition-colors"><span className="material-symbols-outlined">filter_list</span></button>
                    </div>
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-main/40 border-b border-border-subtle">
                                <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Reference ID</th>
                                <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Payroll Month</th>
                                <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Processed Staff</th>
                                <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Total Amount</th>
                                <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Status</th>
                                <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle">
                            {!loading && payrolls.length === 0 && (
                                <tr>
                                    <td colSpan={6} className="px-6 py-8 text-center text-slate-500 text-sm font-bold">
                                        No payroll batches found.
                                    </td>
                                </tr>
                            )}
                            {payrolls.map((run) => (
                                <tr 
                                    key={run.id} 
                                    onClick={() => handleViewDraft(run)}
                                    className="hover:bg-white/[0.02] transition-colors cursor-pointer"
                                >
                                    <td className="px-6 py-4 text-xs font-mono text-slate-300 font-bold">{run.id.substring(0,8).toUpperCase()}</td>
                                    <td className="px-6 py-4 text-sm text-slate-300">{run.date}</td>
                                    <td className="px-6 py-4 text-sm text-slate-300">{run.employees}</td>
                                    <td className="px-6 py-4 text-sm font-bold text-strong">{formatCurrencyFull(run.amount)}</td>
                                    <td className="px-6 py-4">
                                        <span className={`px-2 py-1 rounded-sm text-[10px] font-bold uppercase tracking-widest border ${run.status === 'PAID' ? 'bg-brand-teal/10 text-brand-teal border-brand-teal/20' :
                                            'bg-yellow-500/10 text-yellow-500 border-yellow-500/20'
                                            }`}>
                                            {run.status}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <div className="flex items-center justify-end gap-2" onClick={e => e.stopPropagation()}>
                                            <button 
                                                onClick={(e) => handleViewDraft(run, e)}
                                                className="text-slate-400 hover:text-brand-teal transition-colors p-1 rounded hover:bg-white/5"
                                                title="View Draft Breakdown"
                                            >
                                                <span className="material-symbols-outlined text-[18px]">visibility</span>
                                            </button>
                                            <Link href={`/payroll/${run.id}/edit`}>
                                                <button 
                                                    className="text-slate-400 hover:text-brand-teal transition-colors p-1 rounded hover:bg-white/5" 
                                                    title="Edit Payroll Batch"
                                                >
                                                    <span className="material-symbols-outlined text-[18px]">edit</span>
                                                </button>
                                            </Link>
                                            <Link href={`/payroll/${run.id}/print`} target="_blank">
                                                <button className="text-slate-400 hover:text-brand-teal transition-colors p-1 rounded hover:bg-white/5" title="Print Payroll Record">
                                                    <span className="material-symbols-outlined text-[18px]">print</span>
                                                </button>
                                            </Link>
                                            {run.status !== 'PAID' ? (
                                                <>
                                                    <button 
                                                        onClick={(e) => handleDeleteDraft(run.id, e)}
                                                        disabled={deletingId === run.id}
                                                        className="text-slate-400 hover:text-red-400 transition-colors p-1 rounded hover:bg-white/5 disabled:opacity-50"
                                                        title="Delete Draft"
                                                    >
                                                        <span className="material-symbols-outlined text-[18px]">delete</span>
                                                    </button>
                                                    <button 
                                                        onClick={() => handleApprove(run.id)}
                                                        disabled={approvingId === run.id}
                                                        className="bg-brand-teal hover:bg-brand-teal/80 text-strong text-xs font-bold px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                                                    >
                                                        {approvingId === run.id ? 'Approving...' : 'Approve'}
                                                    </button>
                                                </>
                                            ) : (
                                                <button className="text-slate-500 hover:text-strong transition-colors"><span className="material-symbols-outlined">check_circle</span></button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </DashboardLayout>
    );
}

