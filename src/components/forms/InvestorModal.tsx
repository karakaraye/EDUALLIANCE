import React, { useState } from 'react';

interface InvestorModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

export const InvestorModal = ({ isOpen, onClose, onSuccess, investor }: InvestorModalProps & { investor?: any }) => {
    const [name, setName] = useState('');
    const [amountInvested, setAmountInvested] = useState('');
    const [interestRate, setInterestRate] = useState('');
    const [dateInvested, setDateInvested] = useState('');
    const [address, setAddress] = useState('');
    const [phone, setPhone] = useState('');
    const [bankName, setBankName] = useState('');
    const [accountNumber, setAccountNumber] = useState('');
    const [tenorMonths, setTenorMonths] = useState('12');
    const [displayId, setDisplayId] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState('');

    React.useEffect(() => {
        if (investor) {
            setName(investor.name || '');
            setAmountInvested(investor.amountInvested || '');
            setInterestRate(investor.interestRate || '');
            const rawDate = investor.rawDate ? new Date(investor.rawDate).toISOString().split('T')[0] : '';
            setDateInvested(rawDate);
            setAddress(investor.address || '');
            setPhone(investor.phone || '');
            setBankName(investor.bankName || '');
            setAccountNumber(investor.accountNumber || '');
            setTenorMonths(investor.tenorMonths || '12');
            setDisplayId(investor.displayId || '');
        } else {
            setName('');
            setAmountInvested('');
            setInterestRate('');
            setDateInvested(new Date().toISOString().split('T')[0]);
            setAddress('');
            setPhone('');
            setBankName('');
            setAccountNumber('');
            setTenorMonths('12');
            setDisplayId('');
        }
    }, [investor, isOpen]);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setIsSubmitting(true);

        try {
            const method = investor ? 'PUT' : 'POST';
            const body = {
                id: investor?.id,
                name,
                amountInvested,
                interestRate,
                dateInvested,
                address,
                phone,
                bankName,
                accountNumber,
                tenorMonths: Number(tenorMonths),
                displayId
            };

            const res = await fetch('/api/investors', {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });

            const resData = await res.json().catch(() => ({}));

            if (!res.ok) {
                throw new Error(resData.error || 'Failed to submit the investor');
            }

            if (!investor) {
                setName('');
                setAmountInvested('');
                setInterestRate('');
                setDateInvested(new Date().toISOString().split('T')[0]);
                setAddress('');
                setPhone('');
                setBankName('');
                setAccountNumber('');
            }
            
            onSuccess();
            onClose();
        } catch (err: any) {
            setError(err.message || 'An error occurred. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div 
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto"
            onClick={onClose}
        >
            <div 
                className="bg-panel border border-border-subtle w-full max-w-md rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] my-auto"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-6 py-5 border-b border-border-subtle flex justify-between items-center bg-main/40 shrink-0">
                    <h2 className="text-lg font-black text-strong flex items-center gap-2">
                        <span className="material-symbols-outlined text-brand-teal">handshake</span>
                        {investor ? 'Edit Investor Record' : 'Add New Investor'}
                    </h2>
                    <button type="button" onClick={onClose} className="text-slate-500 hover:text-strong transition-colors">
                        <span className="material-symbols-outlined">close</span>
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
                    <div className="p-6 flex flex-col gap-5 overflow-y-auto custom-scrollbar flex-1">
                        {error && (
                            <div className="p-3 rounded bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-bold">
                                {error}
                            </div>
                        )}

                        <div className="space-y-4">
                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-slate-400">Investor Name</label>
                                <input 
                                    type="text" 
                                    required
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="w-full h-11 px-4 bg-main border border-border-subtle rounded-lg text-sm text-strong focus:border-brand-teal focus:outline-none transition-colors" 
                                    placeholder="e.g. Acme Corp / Jane Doe"
                                />
                            </div>
                            
                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-slate-400">Amount Invested (₦)</label>
                                <input 
                                    type="number" 
                                    required
                                    min="0"
                                    step="any"
                                    value={amountInvested}
                                    onChange={(e) => setAmountInvested(e.target.value)}
                                    className="w-full h-11 px-4 bg-main border border-border-subtle rounded-lg text-sm text-strong focus:border-brand-teal focus:outline-none transition-colors" 
                                    placeholder="Enter amount"
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-slate-400">Interest Rate (%)</label>
                                <input 
                                    type="number" 
                                    required
                                    min="0"
                                    step="any"
                                    value={interestRate}
                                    onChange={(e) => setInterestRate(e.target.value)}
                                    className="w-full h-11 px-4 bg-main border border-border-subtle rounded-lg text-sm text-strong focus:border-brand-teal focus:outline-none transition-colors" 
                                    placeholder="e.g. 5"
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-slate-400">Cert Number</label>
                                <input 
                                    type="text" 
                                    value={displayId}
                                    onChange={(e) => setDisplayId(e.target.value)}
                                    className="w-full h-11 px-4 bg-main border border-border-subtle rounded-lg text-sm text-strong focus:border-brand-teal focus:outline-none transition-colors" 
                                    placeholder="e.g. ED/PH/INV/1035"
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-slate-400">Investor Address</label>
                                <input 
                                    type="text" 
                                    value={address}
                                    onChange={(e) => setAddress(e.target.value)}
                                    className="w-full h-11 px-4 bg-main border border-border-subtle rounded-lg text-sm text-strong focus:border-brand-teal focus:outline-none transition-colors" 
                                    placeholder="Full home/office address"
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-bold text-slate-400">Phone Number</label>
                                <input 
                                    type="text" 
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    className="w-full h-11 px-4 bg-main border border-border-subtle rounded-lg text-sm text-strong focus:border-brand-teal focus:outline-none transition-colors" 
                                    placeholder="e.g. 080..."
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-xs font-bold text-slate-400">Bank Name</label>
                                    <input 
                                        type="text" 
                                        value={bankName}
                                        onChange={(e) => setBankName(e.target.value)}
                                        className="w-full h-11 px-4 bg-main border border-border-subtle rounded-lg text-sm text-strong focus:border-brand-teal focus:outline-none transition-colors" 
                                        placeholder="e.g. Access Bank"
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-xs font-bold text-slate-400">Account Number</label>
                                    <input 
                                        type="text" 
                                        value={accountNumber}
                                        onChange={(e) => setAccountNumber(e.target.value)}
                                        className="w-full h-11 px-4 bg-main border border-border-subtle rounded-lg text-sm text-strong focus:border-brand-teal focus:outline-none transition-colors" 
                                        placeholder="e.g. 0123456789"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-xs font-bold text-slate-400">Tenor (Months)</label>
                                    <input 
                                        type="number" 
                                        required
                                        value={tenorMonths}
                                        onChange={(e) => setTenorMonths(e.target.value)}
                                        className="w-full h-11 px-4 bg-main border border-border-subtle rounded-lg text-sm text-strong focus:border-brand-teal focus:outline-none transition-colors" 
                                        placeholder="e.g. 14"
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-xs font-bold text-slate-400">Effective Date</label>
                                    <input 
                                        type="date" 
                                        required
                                        value={dateInvested}
                                        onChange={(e) => setDateInvested(e.target.value)}
                                        className="w-full h-11 px-4 bg-main border border-border-subtle rounded-lg text-sm text-slate-400 focus:border-brand-teal focus:outline-none transition-colors" 
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="px-6 py-4 border-t border-border-subtle bg-main/40 flex justify-end gap-3 shrink-0">
                        <button 
                            type="button" 
                            onClick={onClose}
                            className="px-5 py-2.5 rounded-lg border border-border-subtle text-slate-300 text-xs font-bold hover:bg-white/5 transition-all"
                        >
                            Cancel
                        </button>
                        <button 
                            type="submit" 
                            disabled={isSubmitting}
                            className={`px-5 py-2.5 rounded-lg text-strong text-xs font-bold transition-all shadow-lg disabled:opacity-50 flex items-center gap-2 ${
                                investor ? 'bg-red-500 hover:bg-red-600 shadow-red-900/20' : 'bg-brand-teal hover:bg-teal-600 shadow-teal-900/20'
                            }`}
                        >
                            {isSubmitting ? (
                                <>
                                    <span className="material-symbols-outlined text-[16px] animate-spin">refresh</span>
                                    Saving...
                                </>
                            ) : (
                                <>
                                    {investor ? 'Force Update Record' : 'Add Investor'}
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};
