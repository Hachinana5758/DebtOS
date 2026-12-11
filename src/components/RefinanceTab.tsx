import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Landmark } from 'lucide-react';
import { CarConfig, DebtAccount, DEBT_TYPE_META } from '../types';
import {
  calcAmortizedMonthly,
  calcBankDebtBurden,
  fmtNumber,
  fmtTHB,
  getRefinanceBanks2569,
} from '../lib/financeEngine';

interface RefinanceTabProps {
  debts: DebtAccount[];
  carConfig: CarConfig;
  onNotify: (msg: string) => void;
}

export const RefinanceTab: React.FC<RefinanceTabProps> = ({ debts, carConfig, onNotify }) => {
  const activeDebts = useMemo(() => debts.filter((d) => d.balance > 0), [debts]);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    activeDebts.map((d) => d.id)
  );
  const [refiRate, setRefiRate] = useState(13.0);
  const [refiTerm, setRefiTerm] = useState(60);

  // Sync selection if debts change and previously selected IDs no longer exist
  useEffect(() => {
    setSelectedIds((prev) => {
      const validIds = new Set(activeDebts.map((d) => d.id));
      const kept = prev.filter((id) => validIds.has(id));
      return kept.length > 0 ? kept : activeDebts.map((d) => d.id);
    });
  }, [activeDebts]);

  const effIncome = carConfig.monthlyIncome + carConfig.annualBonus / 12;
  const maxBotLimit = effIncome * 5;
  const maxDsrPct = effIncome >= 70000 ? 60 : 50;

  const selectedDebts = useMemo(
    () => activeDebts.filter((d) => selectedIds.includes(d.id)),
    [activeDebts, selectedIds]
  );
  const unselectedDebts = useMemo(
    () => activeDebts.filter((d) => !selectedIds.includes(d.id)),
    [activeDebts, selectedIds]
  );

  const selectedPrincipal = useMemo(
    () => selectedDebts.reduce((s, d) => s + d.balance, 0),
    [selectedDebts]
  );
  const selectedOldMin = useMemo(
    () => selectedDebts.reduce((s, d) => s + d.minPayment, 0),
    [selectedDebts]
  );
  const selectedWeightedApr = useMemo(() => {
    if (selectedPrincipal <= 0) return 0;
    return (
      selectedDebts.reduce((s, d) => s + d.balance * d.apr, 0) / selectedPrincipal
    );
  }, [selectedDebts, selectedPrincipal]);

  const newLoan = useMemo(
    () => calcAmortizedMonthly(selectedPrincipal, refiRate, refiTerm),
    [selectedPrincipal, refiRate, refiTerm]
  );

  const bankBurdenBefore = useMemo(() => calcBankDebtBurden(activeDebts), [activeDebts]);
  const bankBurdenAfter = useMemo(
    () => calcBankDebtBurden(unselectedDebts) + newLoan.monthly,
    [unselectedDebts, newLoan.monthly]
  );

  const dsrBefore = effIncome > 0 ? (bankBurdenBefore / effIncome) * 100 : 100;
  const dsrAfter = effIncome > 0 ? (bankBurdenAfter / effIncome) * 100 : 100;
  const monthlyCashflowRelief = selectedOldMin - newLoan.monthly;
  const exceedsBotCap = selectedPrincipal > maxBotLimit && maxBotLimit > 0;
  const isWorthwhile = selectedPrincipal > 0 && refiRate < selectedWeightedApr;

  const banks = useMemo(() => getRefinanceBanks2569(effIncome), [effIncome]);

  const toggleDebt = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-8">
      {/* Selection & Simulator */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              เลือกหนี้ที่ต้องการรวบยอด &amp; กำหนดเงื่อนไขสินเชื่อใหม่
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 num-tabular">
              เพดานวงเงินไม่ใช้หลักทรัพย์ค้ำประกันของ ธปท. (5 เท่าของรายได้):{' '}
              <strong className="text-slate-800 dark:text-slate-200">{fmtTHB(maxBotLimit)}</strong>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds(activeDebts.map((d) => d.id))}
              className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              เลือกทั้งหมด
            </button>
            <button
              type="button"
              onClick={() =>
                setSelectedIds(activeDebts.filter((d) => d.apr >= 20).map((d) => d.id))
              }
              className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              เฉพาะดอกเบี้ย ≥ 20%
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Debt Checkboxes */}
          <div className="lg:col-span-6 space-y-2">
            {activeDebts.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                ไม่มีบัญชีหนี้คงค้างสำหรับการรวมหนี้
              </div>
            ) : (
              activeDebts.map((d) => {
                const checked = selectedIds.includes(d.id);
                return (
                  <label
                    key={d.id}
                    className={`flex items-center justify-between gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                      checked
                        ? 'border-teal-600/60 bg-teal-50/40 dark:bg-teal-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDebt(d.id)}
                        className="w-4 h-4 accent-teal-600 rounded shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {d.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {d.institution} · {DEBT_TYPE_META[d.type].label} · ขั้นต่ำ{' '}
                          <span className="num-tabular">{fmtTHB(d.minPayment)}</span>
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0 num-tabular">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {fmtTHB(d.balance)}
                      </div>
                      <div
                        className={`text-xs font-medium ${
                          d.apr >= 20
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {fmtNumber(d.apr, 2)}% / ปี
                      </div>
                    </div>
                  </label>
                );
              })
            )}
          </div>

          {/* Terms & Evaluation */}
          <div className="lg:col-span-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  ดอกเบี้ยรวมหนี้ใหม่ (%/ปี ลดต้นลดดอก)
                </span>
                <input
                  type="number"
                  min={1}
                  max={28}
                  step={0.1}
                  value={refiRate}
                  onChange={(e) =>
                    setRefiRate(Math.min(28, Math.max(0.5, Number(e.target.value) || 0.5)))
                  }
                  className="w-full px-3 py-2 text-sm num-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  ระยะเวลาผ่อนใหม่ (งวด)
                </span>
                <select
                  value={refiTerm}
                  onChange={(e) => setRefiTerm(Number(e.target.value) || 60)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                >
                  <option value={36}>36 งวด (3 ปี)</option>
                  <option value={48}>48 งวด (4 ปี)</option>
                  <option value={60}>60 งวด (5 ปี)</option>
                  <option value={72}>72 งวด (6 ปี)</option>
                  <option value={84}>84 งวด (7 ปี)</option>
                </select>
              </label>
            </div>

            {/* Feasibility Verdict */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 space-y-3">
              <div className="flex items-start gap-2.5">
                {selectedPrincipal === 0 ? (
                  <AlertTriangle className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                ) : isWorthwhile ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 mt-0.5 shrink-0" />
                )}
                <div className="space-y-1">
                  <div
                    className={`text-sm font-semibold ${
                      selectedPrincipal === 0
                        ? 'text-slate-600 dark:text-slate-400'
                        : isWorthwhile
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {selectedPrincipal === 0
                      ? 'เลือกอย่างน้อย 1 บัญชีเพื่อจำลองการรวมหนี้'
                      : isWorthwhile
                        ? 'คุ้มค่าที่จะรวมหนี้ — อัตราดอกเบี้ยลดลงและช่วยลดภาระรายเดือน'
                        : 'ไม่คุ้ม — ดอกเบี้ยใหม่สูงกว่าหรือเท่ากับค่าเฉลี่ยหนี้เดิม'}
                  </div>
                  {exceedsBotCap && (
                    <div className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                      ยอดที่เลือก ({fmtTHB(selectedPrincipal)}) เกินเพดาน 5 เท่าของ ธปท. (
                      {fmtTHB(maxBotLimit)}) แนะนำรวบเฉพาะบัตรดอกเบี้ย 25% ก่อน
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
                <div>
                  <div className="text-slate-500 dark:text-slate-400">ยอดที่เลือกรวม</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white num-tabular mt-0.5">
                    {fmtTHB(selectedPrincipal)}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 num-tabular">
                    ดอกเดิมเฉลี่ย {fmtNumber(selectedWeightedApr, 2)}% → ใหม่{' '}
                    {fmtNumber(refiRate, 2)}%
                  </div>
                </div>

                <div>
                  <div className="text-slate-500 dark:text-slate-400">ค่างวดใหม่ / เดือน</div>
                  <div className="text-sm font-bold text-teal-700 dark:text-teal-400 num-tabular mt-0.5">
                    {fmtTHB(newLoan.monthly)}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 num-tabular">
                    {monthlyCashflowRelief >= 0
                      ? `ลดภาระต่อเดือน ${fmtTHB(monthlyCashflowRelief)}`
                      : `ค่างวดเพิ่ม ${fmtTHB(Math.abs(monthlyCashflowRelief))}/ด.`}
                  </div>
                </div>

                <div>
                  <div className="text-slate-500 dark:text-slate-400">Bank DSR ก่อน → หลังรวม</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white num-tabular mt-0.5">
                    {fmtNumber(dsrBefore, 1)}% →{' '}
                    <span
                      className={
                        dsrAfter <= maxDsrPct
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }
                    >
                      {fmtNumber(dsrAfter, 1)}%
                    </span>
                  </div>
                </div>

                <div>
                  <div className="text-slate-500 dark:text-slate-400">ดอกเบี้ยรวมตลอดสัญญาใหม่</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white num-tabular mt-0.5">
                    {fmtTHB(newLoan.totalInterest)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5 Thai Banks Comparison Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Landmark className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              เทียบ 5 ธนาคารสินเชื่อรวมหนี้ (ไม่ใช้บ้านค้ำ) — เกณฑ์ปี 2569
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              กด "ใช้เรตนี้" เพื่อทดลองแทนค่าดอกเบี้ยและจำนวนงวดในตารางคำนวณด้านบนทันที
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 pl-5 pr-3">ธนาคาร / จุดเด่น</th>
                <th className="py-3 px-3 text-right">ดอกเบี้ย/ปี</th>
                <th className="py-3 px-3 text-right">ผ่อนสูงสุด</th>
                <th className="py-3 px-3 text-right">วงเงินสูงสุด</th>
                <th className="py-3 px-3 text-right">ค่างวดประมาณการ</th>
                <th className="py-3 pl-3 pr-5 text-right">ทดลองใช้</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {banks.map((bank) => {
                const effectivePrincipal = Math.min(selectedPrincipal, bank.maxLimit);
                const est = calcAmortizedMonthly(effectivePrincipal, bank.rate, bank.term);
                const isSelected =
                  Math.abs(refiRate - bank.rate) < 0.01 && refiTerm === bank.term;

                return (
                  <tr
                    key={bank.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 pl-5 pr-3">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {bank.name}
                        <span className="font-normal text-xs text-teal-700 dark:text-teal-400">
                          {' '}
                          · {bank.highlight}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {bank.note}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-right font-semibold text-slate-900 dark:text-white num-tabular whitespace-nowrap">
                      {fmtNumber(bank.rate, 2)}%
                    </td>
                    <td className="py-3.5 px-3 text-right text-slate-600 dark:text-slate-400 num-tabular whitespace-nowrap">
                      {bank.term} งวด
                    </td>
                    <td className="py-3.5 px-3 text-right text-slate-600 dark:text-slate-400 num-tabular whitespace-nowrap">
                      {fmtTHB(bank.maxLimit)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-semibold text-slate-900 dark:text-white num-tabular whitespace-nowrap">
                      {selectedPrincipal > 0 ? `${fmtTHB(est.monthly)}/ด.` : '—'}
                    </td>
                    <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setRefiRate(bank.rate);
                          setRefiTerm(bank.term);
                          onNotify(`ใช้เรต ${bank.name} (${bank.rate}% · ${bank.term} งวด) แล้ว`);
                        }}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          isSelected
                            ? 'bg-teal-600 text-white'
                            : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90'
                        }`}
                      >
                        {isSelected ? 'กำลังใช้งาน' : 'ใช้เรตนี้'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
