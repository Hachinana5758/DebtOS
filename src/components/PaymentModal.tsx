import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { BLUEPRINT_LIMITS, DebtAccount } from '../types';
import { fmtTHB, getCurrentMonthKey } from '../lib/financeEngine';

interface PaymentModalProps {
  debt: DebtAccount | null;
  onClose: () => void;
  onConfirm: (payload: {
    debt: DebtAccount;
    amount: number;
    principalPaid: number;
    interestPaid: number;
    monthKey: string;
    note: string;
  }) => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({ debt, onClose, onConfirm }) => {
  const [amount, setAmount] = useState(0);
  const [monthKey, setMonthKey] = useState(() => getCurrentMonthKey());
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!debt) return;
    setAmount(Math.min(debt.balance, Math.max(debt.minPayment, 1000)));
    setMonthKey(getCurrentMonthKey());
    setNote('');
  }, [debt]);

  if (!debt) return null;

  const estMonthlyInterest = Math.round(debt.balance * (debt.apr / 100 / 12));
  const interestPaid = Math.min(amount, estMonthlyInterest);
  const principalPaid = Math.min(debt.balance, Math.max(0, amount - interestPaid));
  const nextBalance = Math.max(0, Math.round(debt.balance - principalPaid));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (amount <= 0) return;
    onConfirm({
      debt,
      amount: Math.round(amount),
      principalPaid: Math.round(principalPaid),
      interestPaid: Math.round(interestPaid),
      monthKey,
      note: note.trim().slice(0, BLUEPRINT_LIMITS.NOTE_MAX_LEN),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xl">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2
              id="payment-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-white"
            >
              บันทึกการชำระหนี้จริง
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {debt.name} · {debt.institution}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setAmount(Math.min(debt.balance, debt.minPayment))}
              className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              จ่ายขั้นต่ำ ({fmtTHB(debt.minPayment)})
            </button>
            <button
              type="button"
              onClick={() => setAmount(Math.min(debt.balance + estMonthlyInterest, debt.minPayment + 5000))}
              className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              +โปะ ฿5,000
            </button>
            <button
              type="button"
              onClick={() => setAmount(Math.round(debt.balance + estMonthlyInterest))}
              className="px-2.5 py-1 text-xs font-medium rounded-md border border-teal-600/50 bg-teal-50/50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300"
            >
              ปิดยอดทั้งหมด
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                จำนวนเงินที่จ่ายจริง (บาท)
              </span>
              <input
                type="number"
                min={1}
                max={BLUEPRINT_LIMITS.MAX_BALANCE}
                step={100}
                value={amount}
                onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))}
                required
                className="w-full px-3 py-2 text-sm num-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                รอบบิลเดือน
              </span>
              <input
                type="month"
                value={monthKey}
                onChange={(e) => {
                  if (e.target.value) setMonthKey(e.target.value);
                }}
                required
                className="w-full px-3 py-2 text-sm num-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              หมายเหตุ (ไม่บังคับ)
            </span>
            <input
              type="text"
              maxLength={BLUEPRINT_LIMITS.NOTE_MAX_LEN}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="เช่น โปะเพิ่มจากโบนัส / โอนผ่าน Mobile Banking"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
            />
          </label>

          {/* Breakdown Preview */}
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">ดอกเบี้ยรอบนี้โดยประมาณ</span>
              <span className="text-rose-600 dark:text-rose-400 font-medium num-tabular">
                {fmtTHB(interestPaid)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">ตัดเงินต้นจริง</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold num-tabular">
                {fmtTHB(principalPaid)}
              </span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-slate-200 dark:border-slate-800">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                ยอดหนี้คงเหลือหลังจ่าย
              </span>
              <span className="font-bold text-slate-900 dark:text-white num-tabular">
                {fmtTHB(nextBalance)}
              </span>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white transition-colors"
            >
              ยืนยันบันทึกการจ่าย
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
