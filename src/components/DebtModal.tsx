import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  BANK_DIRECTORY,
  BLUEPRINT_LIMITS,
  DebtAccount,
  DebtType,
  DEBT_TYPE_META,
} from '../types';
import { clampNum, sanitizeId } from '../lib/financeEngine';

interface DebtModalProps {
  open: boolean;
  editingDebt: DebtAccount | null;
  onClose: () => void;
  onSave: (debt: DebtAccount, isExisting: boolean) => void;
}

export const DebtModal: React.FC<DebtModalProps> = ({
  open,
  editingDebt,
  onClose,
  onSave,
}) => {
  const [type, setType] = useState<DebtType>('credit_card');
  const [institution, setInstitution] = useState(BANK_DIRECTORY[0]);
  const [name, setName] = useState('');
  const [balance, setBalance] = useState<number>(100000);
  const [apr, setApr] = useState<number>(16);
  const [minPayment, setMinPayment] = useState<number>(8000);
  const [dueDay, setDueDay] = useState<number>(1);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingDebt) {
      setType(editingDebt.type);
      setInstitution(editingDebt.institution);
      setName(editingDebt.name);
      setBalance(editingDebt.balance);
      setApr(editingDebt.apr);
      setMinPayment(editingDebt.minPayment);
      setDueDay(editingDebt.dueDay);
    } else {
      setType('credit_card');
      setInstitution(BANK_DIRECTORY[0]);
      setName('');
      setBalance(100000);
      setApr(16);
      setMinPayment(8000);
      setDueDay(1);
    }
  }, [open, editingDebt]);

  if (!open) return null;

  const handleTypeChange = (nextType: DebtType) => {
    setType(nextType);
    if (!editingDebt) {
      const meta = DEBT_TYPE_META[nextType];
      setApr(meta.defaultApr);
      setMinPayment(Math.round(balance * meta.minRatio));
    }
  };

  const handleBalanceChange = (nextBal: number) => {
    const safe = Math.max(0, nextBal);
    setBalance(safe);
    if (!editingDebt) {
      setMinPayment(Math.round(safe * DEBT_TYPE_META[type].minRatio));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim().slice(0, BLUEPRINT_LIMITS.NAME_MAX_LEN);
    if (!trimmedName) {
      setError('กรุณาระบุชื่อเรียกบัญชีหนี้');
      return;
    }

    const debt: DebtAccount = {
      id: editingDebt
        ? editingDebt.id
        : sanitizeId(`debt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, 'debt'),
      type,
      institution:
        institution.trim().slice(0, BLUEPRINT_LIMITS.INSTITUTION_MAX_LEN) || 'อื่นๆ',
      name: trimmedName,
      balance: clampNum(balance, 0, BLUEPRINT_LIMITS.MAX_BALANCE, 0),
      apr: clampNum(apr, 0, BLUEPRINT_LIMITS.MAX_APR, 0),
      minPayment: clampNum(minPayment, 0, BLUEPRINT_LIMITS.MAX_BUDGET, 0),
      dueDay: Math.round(clampNum(dueDay, 1, 31, 1)),
      paidMonths: editingDebt ? editingDebt.paidMonths : [],
    };
    onSave(debt, Boolean(editingDebt));
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="debt-modal-title"
    >
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xl">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 id="debt-modal-title" className="text-base font-semibold text-slate-900 dark:text-white">
            {editingDebt ? 'แก้ไขบัญชีหนี้' : 'เพิ่มบัญชีหนี้ใหม่'}
          </h2>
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
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-xs text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                ประเภทหนี้
              </span>
              <select
                value={type}
                onChange={(e) => handleTypeChange(e.target.value as DebtType)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              >
                {(Object.keys(DEBT_TYPE_META) as DebtType[]).map((key) => (
                  <option key={key} value={key}>
                    {DEBT_TYPE_META[key].label} ({DEBT_TYPE_META[key].summary})
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                ธนาคาร / สถาบันการเงิน
              </span>
              <select
                value={BANK_DIRECTORY.includes(institution) ? institution : 'อื่นๆ'}
                onChange={(e) => setInstitution(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              >
                {BANK_DIRECTORY.map((bank) => (
                  <option key={bank} value={bank}>
                    {bank}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              ชื่อเรียกบัญชี (สูงสุด {BLUEPRINT_LIMITS.NAME_MAX_LEN} ตัวอักษร)
            </span>
            <input
              type="text"
              maxLength={BLUEPRINT_LIMITS.NAME_MAX_LEN}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="เช่น บัตรเครดิต UOB Premier, บัตรกดเงินสด Cash Plus"
              required
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                ยอดหนี้คงเหลือ (บาท)
              </span>
              <input
                type="number"
                min={0}
                max={BLUEPRINT_LIMITS.MAX_BALANCE}
                step={100}
                value={balance}
                onChange={(e) => handleBalanceChange(Number(e.target.value) || 0)}
                required
                className="w-full px-3 py-2 text-sm num-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                อัตราดอกเบี้ยต่อปี (APR %)
              </span>
              <input
                type="number"
                min={0}
                max={100}
                step={0.1}
                value={apr}
                onChange={(e) => setApr(Math.max(0, Number(e.target.value) || 0))}
                required
                className="w-full px-3 py-2 text-sm num-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                ยอดขั้นต่ำ / เดือน (บาท)
              </span>
              <input
                type="number"
                min={0}
                max={BLUEPRINT_LIMITS.MAX_BUDGET}
                step={100}
                value={minPayment}
                onChange={(e) => setMinPayment(Math.max(0, Number(e.target.value) || 0))}
                required
                className="w-full px-3 py-2 text-sm num-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                วันครบกำหนดชำระ (1–31)
              </span>
              <input
                type="number"
                min={1}
                max={31}
                value={dueDay}
                onChange={(e) => setDueDay(Math.min(31, Math.max(1, Number(e.target.value) || 1)))}
                required
                className="w-full px-3 py-2 text-sm num-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
            </label>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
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
              {editingDebt ? 'บันทึกการแก้ไข' : 'เพิ่มบัญชีหนี้'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
