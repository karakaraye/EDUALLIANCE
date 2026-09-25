'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { round2 } from '@/utils/payroll-utils';

export default function PrintPayrollPage() {
    const params = useParams();
    const id = params.id as string;
    
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [employees, setEmployees] = useState<any[]>([]);
    const [month, setMonth] = useState('');
    const [dateStr, setDateStr] = useState('');
    const [isMounted, setIsMounted] = useState(false);

    useEffect(() => {
        setIsMounted(true);
        fetch(`/api/payroll/${id}`)
            .then(res => res.json())
            .then(resData => {
                if (resData && Array.isArray(resData.details) && resData.details.length > 0) {
                    setEmployees(resData.details);
                    setMonth(resData.month || '');
                    setDateStr(resData.date || '');
                    setTimeout(() => window.print(), 600);
                }
            })
            .catch(err => console.error("Failed to load payroll print data from Supabase API:", err));
    }, [id]);

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(amount);
    };

    const getMonthYear = () => {
        if (month && month.includes('-')) {
            const [year, m] = month.split('-');
            const date = new Date(Date.UTC(parseInt(year), parseInt(m) - 1, 1));
            return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
        }
        if (dateStr) return dateStr;
        if (month) return month;
        return 'N/A';
    };

    if (!isMounted) return null;

    if (employees.length === 0) {
        return (
            <div className="p-10 font-sans text-center">
                <h2 className="text-xl font-bold mb-2">Loading Payroll Packet...</h2>
                <p className="text-gray-500 text-sm">Fetching payroll records from database...</p>
            </div>
        );
    }

    const monthYear = getMonthYear();
    const totalBasic = round2(employees.reduce((sum, emp) => sum + Number(emp.baseSalary || 0), 0));
    const totalAllowances = round2(employees.reduce((sum, emp) => {
        const allowObj = emp.allowancesList || {};
        return sum + Number(Object.values(allowObj).reduce((a: any, b: any) => Number(a) + Number(b), 0));
    }, 0));
    const totalPension = round2(employees.reduce((sum, emp) => sum + Number(emp.breakdown?.pension || 0), 0));
    const totalPaye = round2(employees.reduce((sum, emp) => sum + Number(emp.breakdown?.paye || 0), 0));
    const totalMoneyPaid = round2(employees.reduce((sum, emp) => sum + Number(emp.breakdown?.net || 0), 0));

    return (
        <div className="bg-white min-h-screen text-black font-sans p-8 max-w-4xl mx-auto print:p-0 print:m-0">
            <style jsx global>{`
                @media print {
                    @page { margin: 10mm; size: portrait; }
                    body { 
                        visibility: visible !important;
                        background: white !important; 
                    }
                    nav, footer, .no-print { display: none !important; }
                    
                    /* Force a hard page break after each employee payslip so they print on separate sheets */
                    .print-break {
                        page-break-after: always;
                    }
                    /* Prevent an empty blank page at the very end of the stack */
                    .print-break:last-child {
                        page-break-after: auto;
                    }
                }
            `}</style>

            <button 
                onClick={() => window.print()}
                className="no-print fixed top-10 right-10 bg-black text-white px-6 py-3 rounded-xl font-bold hover:bg-gray-800 shadow-xl z-50 flex items-center gap-2"
            >
                <span className="material-symbols-outlined">print</span> Print Full Packet
            </button>

            {/* Master Summary Sheet */}
            <div className="print-break mb-20 pb-16 border-b-4 border-black print:mb-0 print:pb-0 print:border-none">
                <div className="mb-8 border-b-2 border-black pb-6">
                    <h1 className="text-3xl font-black uppercase tracking-widest text-[#006059]">Edualliance Financials</h1>
                    <h2 className="text-xl font-bold mt-2">Certified Master Payroll Record</h2>
                    
                    {/* Header Provision: Month & Year replaced Batch Number, with Total Money Paid That Month */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6 p-4 bg-gray-50 border border-gray-300 rounded-lg">
                        <div>
                            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block">Payroll Month & Year</span>
                            <span className="text-base font-black text-black">{monthYear}</span>
                        </div>
                        <div className="md:text-center">
                            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block">Total Staff</span>
                            <span className="text-base font-black text-black">{employees.length} Employees</span>
                        </div>
                        <div className="md:text-right">
                            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block">Total Money Paid That Month</span>
                            <span className="text-xl font-black text-[#006059] font-mono">{formatCurrency(totalMoneyPaid)}</span>
                        </div>
                    </div>
                </div>

                <table className="w-full text-left text-xs border-collapse border border-gray-300 mb-6">
                    <thead>
                        <tr className="bg-gray-100 border-b-2 border-black text-gray-700">
                            <th className="p-2 border border-gray-300 w-[15%]">Name</th>
                            <th className="p-2 border border-gray-300 w-[15%]">Bank Details</th>
                            <th className="p-2 border border-gray-300 text-right w-[10%]">Basic Salary</th>
                            <th className="p-2 border border-gray-300 w-[20%]">Allowances</th>
                            <th className="p-2 border border-gray-300 text-right w-[10%]">Pension</th>
                            <th className="p-2 border border-gray-300 text-right w-[10%]">P.A.Y.E</th>
                            <th className="p-2 border-gray-300 border-l-2 text-right font-black w-[10%] bg-gray-50">Net Disbursed</th>
                        </tr>
                    </thead>
                    <tbody>
                        {employees.map((emp, i) => {
                            const allowObj = emp.allowancesList || {};
                            const allowancesArr = Object.entries(allowObj).filter(([, val]) => Number(val) > 0);
                            
                            return (
                                <tr key={`master-${i}`} className="border-b border-gray-300 hover:bg-gray-50 transition-colors">
                                    <td className="p-2 border border-gray-300 font-bold">{emp.employeeName}</td>
                                    <td className="p-2 border border-gray-300 font-mono text-[10px]">
                                        <div>{emp.bankName || 'N/A'}</div>
                                        <div>{emp.accountNumber || 'N/A'}</div>
                                    </td>
                                    <td className="p-2 border border-gray-300 text-right text-gray-800 font-mono">{formatCurrency(emp.baseSalary)}</td>
                                    <td className="p-2 border border-gray-300 text-[10px]">
                                        {allowancesArr.length > 0 ? (
                                            <ul className="list-disc pl-4 m-0 text-gray-700">
                                                {allowancesArr.map(([k, v]) => (
                                                    <li key={k} className="capitalize">{k}: {formatCurrency(Number(v))}</li>
                                                ))}
                                            </ul>
                                        ) : <span className="text-gray-400 italic">None</span>}
                                    </td>
                                    <td className="p-2 border border-gray-300 text-right text-red-600 font-mono">
                                        -{formatCurrency(emp.breakdown?.pension || 0)}
                                    </td>
                                    <td className="p-2 border border-gray-300 text-right text-red-600 font-mono">
                                        -{formatCurrency(emp.breakdown?.paye || 0)}
                                    </td>
                                    <td className="p-2 border-gray-300 border-l-2 text-right font-black bg-gray-50 text-[#006059] font-mono">
                                        {formatCurrency(emp.breakdown?.net || 0)}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                    <tfoot className="border-t-2 border-black bg-gray-100 font-bold">
                        <tr>
                            <td className="p-2 border border-gray-300 font-black text-gray-800" colSpan={2}>
                                TOTAL ({employees.length} STAFF)
                            </td>
                            <td className="p-2 border border-gray-300 text-right font-mono text-gray-800">
                                {formatCurrency(totalBasic)}
                            </td>
                            <td className="p-2 border border-gray-300 text-right font-mono text-gray-800">
                                {formatCurrency(totalAllowances)}
                            </td>
                            <td className="p-2 border border-gray-300 text-right font-mono text-red-600">
                                -{formatCurrency(totalPension)}
                            </td>
                            <td className="p-2 border border-gray-300 text-right font-mono text-red-600">
                                -{formatCurrency(totalPaye)}
                            </td>
                            <td className="p-2 border border-gray-300 border-l-2 text-right font-black bg-emerald-50 text-[#006059] font-mono text-sm">
                                {formatCurrency(totalMoneyPaid)}
                            </td>
                        </tr>
                    </tfoot>
                </table>

                {/* Prominent provision for Total Money Paid That Month */}
                <div className="mb-10 p-4 border-2 border-[#006059] bg-[#006059]/5 rounded-xl flex items-center justify-between">
                    <div>
                        <span className="text-xs font-black uppercase tracking-wider text-[#006059] block">Total Money Paid That Month</span>
                        <span className="text-xs text-gray-600 font-medium">Certified net disbursement for {monthYear}</span>
                    </div>
                    <div className="text-right">
                        <span className="text-2xl font-black text-[#006059] font-mono">{formatCurrency(totalMoneyPaid)}</span>
                    </div>
                </div>

                <div className="flex justify-between px-10 text-sm mt-16 text-gray-600">
                    <div className="text-center">
                        <div className="w-48 border-b border-gray-400 mb-2"></div>
                        <span className="font-bold">Prepared By (HR)</span>
                    </div>
                    <div className="text-center">
                        <div className="w-48 border-b border-gray-400 mb-2"></div>
                        <span className="font-bold">Authorized By (Finance)</span>
                    </div>
                </div>
            </div>

            {/* Individual Employee Payslips */}
            {employees.map((emp, idx) => {
                const allowObj = emp.allowancesList || {};
                const allowancesArr = Object.entries(allowObj).filter(([, val]) => Number(val) > 0);
                const totalEmployeeAllowances = round2(allowancesArr.reduce((sum, [,v]) => sum + Number(v), 0));
                
                return (
                    <div key={idx} className="print-break mb-16 pb-16 border-b-2 border-dashed border-gray-300 print:mb-0 print:pb-0 print:border-none">
                        {/* Payslip Header: Replaced Batch ID with Month and Year */}
                        <div className="flex justify-between items-start mb-6 border-b-2 border-black pb-4">
                            <div>
                                <h1 className="text-3xl font-black uppercase tracking-widest text-[#006059]">Edualliance</h1>
                                <h2 className="text-lg font-bold mt-1 text-gray-600">Official Payslip</h2>
                            </div>
                            <div className="text-right text-sm">
                                <p><span className="font-bold">Payroll Month & Year:</span> {monthYear}</p>
                                <p><span className="font-bold">Date Printed:</span> {new Date().toLocaleDateString('en-GB')}</p>
                            </div>
                        </div>

                        {/* Employee Details Box */}
                        <div className="grid grid-cols-2 gap-4 mb-8 bg-gray-50 p-5 border border-gray-200 rounded-lg">
                            <div>
                                <p className="text-xs text-gray-500 font-bold uppercase mb-1">Employee Name</p>
                                <p className="text-xl font-black text-black">{emp.employeeName}</p>
                            </div>
                            <div className="text-right">
                                <p className="text-xs text-gray-500 font-bold uppercase mb-1">Deposit Information</p>
                                <p className="text-sm font-bold text-black">{emp.bankName || 'N/A'}</p>
                                <p className="text-sm font-mono text-gray-700">{emp.accountNumber || 'N/A'}</p>
                            </div>
                        </div>

                        {/* Financials Table */}
                        <table className="w-full text-left border-collapse mb-10">
                            <thead>
                                <tr className="border-b-2 border-black bg-gray-100 uppercase text-[10px] tracking-widest text-gray-600">
                                    <th className="p-3">Earnings</th>
                                    <th className="p-3 text-right">Amount</th>
                                    <th className="p-3 border-l-2 border-white pl-4">Deductions</th>
                                    <th className="p-3 text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody className="text-sm">
                                {/* Base Salary Row */}
                                <tr className="border-b border-gray-200">
                                    <td className="p-3 font-bold text-gray-800">Basic Salary</td>
                                    <td className="p-3 text-right text-gray-800 font-mono">{formatCurrency(emp.baseSalary)}</td>
                                    
                                    <td className="p-3 border-l-2 border-gray-100 font-bold text-gray-800 pl-4">P.A.Y.E Tax</td>
                                    <td className="p-3 text-right text-red-600 font-mono">-{formatCurrency(emp.breakdown?.paye || 0)}</td>
                                </tr>
                                
                                {/* Allowances / Pension Row */}
                                <tr>
                                    <td className="p-3 font-bold align-top text-gray-800">
                                        Allowances
                                        {allowancesArr.length > 0 && (
                                            <ul className="list-disc pl-5 mt-2 text-xs text-gray-600 font-normal">
                                                {allowancesArr.map(([k, v]) => (
                                                    <li key={k} className="capitalize mb-1">{k}: {formatCurrency(Number(v))}</li>
                                                ))}
                                            </ul>
                                        )}
                                        {allowancesArr.length === 0 && <p className="text-xs text-gray-400 mt-1 font-normal italic">No allowances logged.</p>}
                                    </td>
                                    <td className="p-3 text-right align-top text-gray-800 font-mono pt-3">
                                        {formatCurrency(totalEmployeeAllowances)}
                                    </td>
                                    
                                    <td className="p-3 border-l-2 border-gray-100 font-bold align-top text-gray-800 pl-4">Pension</td>
                                    <td className="p-3 text-right align-top text-red-600 font-mono pt-3">-{formatCurrency(emp.breakdown?.pension || 0)}</td>
                                </tr>
                            </tbody>
                            <tfoot className="border-t-2 border-black bg-gray-50">
                                <tr>
                                    <td className="p-4 font-black text-right text-gray-600" colSpan={3}>TOTAL MONEY PAID THIS MONTH</td>
                                    <td className="p-4 font-black text-right text-2xl text-[#006059] font-mono">{formatCurrency(emp.breakdown?.net || 0)}</td>
                                </tr>
                            </tfoot>
                        </table>

                        {/* Signatures */}
                        <div className="flex justify-between px-10 text-sm mt-16 text-gray-600">
                            <div className="text-center">
                                <div className="w-48 border-b border-gray-400 mb-2"></div>
                                <span className="font-bold">Prepared By (HR)</span>
                            </div>
                            <div className="text-center">
                                <div className="w-48 border-b border-gray-400 mb-2"></div>
                                <span className="font-bold">Authorized By (Finance)</span>
                            </div>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
