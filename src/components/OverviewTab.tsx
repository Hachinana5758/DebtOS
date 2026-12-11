import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  ArrowUpDown,
  Camera,
  Car,
  CreditCard,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Wallet,
} from 'lucide-react';
import { CarConfig, DebtAccount, DebtType, DEBT_TYPE_META, MonthlySnapshot } from '../types';
import {
  calcPortfolioMetrics,
  estimateCarAffordabilityFromDebt,
  fmtNumber,
  fmtTHB,
  getBankMeta,
  getCurrentMonthKey,
  rankCardClosurePriority,
} from '../lib/financeEngine';

interface OverviewTabProps {
  debts: DebtAccount[];
  snapshots: MonthlySnapshot[];
  monthlyBudget: number;
  carConfig: CarConfig;
  isDark: boolean;
  onAddDebt: () => void;
  onEditDebt: (debt: DebtAccount) => void;
  onDeleteDebt: (debt: DebtAccount) => void;
  onOpenPayment: (debt: DebtAccount) => void;
  onSaveSnapshot: () => void;
  onDeleteSnapshot: (snapId: string) => void;
  onOpenCarPlan: (subTab?: 'car' | 'cards' | 'plan') => void;
}

type SortKey = 'apr_desc' | 'balance_asc' | 'balance_desc' | 'due_asc';

export const OverviewTab: React.FC<OverviewTabProps> = ({
  debts,
  snapshots,
  monthlyBudget,
  carConfig,
  isDark,
  onAddDebt,
  onEditDebt,
  onDeleteDebt,
  onOpenPayment,
  onSaveSnapshot,
  onDeleteSnapshot,
  onOpenCarPlan,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | DebtType>('all');
  const [sortBy, setSortBy] = useState<SortKey>('apr_desc');

  const currentMonthKey = getCurrentMonthKey();
  const metrics = useMemo(() => calcPortfolioMetrics(debts), [debts]);
  const carAffordNow = useMemo(
    () => estimateCarAffordabilityFromDebt(carConfig, metrics.bankMonthlyBurden),
    [carConfig, metrics.bankMonthlyBurden]
  );
  const topClosureCard = useMemo(
    () => rankCardClosurePriority(debts, carConfig, 'balanced')[0] ?? null,
    [debts, carConfig]
  );

  const budgetCoveragePct =
    monthlyBudget > 0 ? Math.min(999, (metrics.totalMinPayment / monthlyBudget) * 100) : 0;
  const monthlySurplus = monthlyBudget - metrics.totalMinPayment;

  const availableTypes = useMemo(() => {
    const set = new Set<DebtType>();
    debts.forEach((d) => set.add(d.type));
    return Array.from(set);
  }, [debts]);

  const filteredDebts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return debts
      .filter((d) => {
        if (typeFilter !== 'all' && d.type !== typeFilter) return false;
        if (!q) return true;
        return (
          d.name.toLowerCase().includes(q) ||
          d.institution.toLowerCase().includes(q) ||
          DEBT_TYPE_META[d.type].label.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'apr_desc') return b.apr - a.apr || b.balance - a.balance;
        if (sortBy === 'balance_asc') return a.balance - b.balance || b.apr - a.apr;
        if (sortBy === 'balance_desc') return b.balance - a.balance;
        return a.dueDay - b.dueDay;
      });
  }, [debts, searchTerm, typeFilter, sortBy]);

  const totalReduced = useMemo(() => {
    if (snapshots.length < 2) return 0;
    return snapshots[0].total - snapshots[snapshots.length - 1].total;
  }, [snapshots]);

  const chartData = useMemo(
    () =>
      snapshots.map((s) => ({
        id: s.id,
        label: s.label,
        total: s.total,
      })),
    [snapshots]
  );

  return (
    <div className="space-y-6">
      {/* Plain-Thai Quick Answers Hero Strip */}
      <section aria-label="สรุปคำตอบสำคัญสำหรับคุณตอนนี้" className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Card 1: Which card to pay off first */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-teal-700 dark:text-teal-400">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>คำแนะนำอันดับ 1: ปิดบัตรใบไหนก่อนดี?</span>
            </div>
            {topClosureCard ? (
              <>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  แนะนำปิด {topClosureCard.debt.name} ({topClosureCard.debt.institution}) ก่อน
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  ยอดค้าง <strong className="num-tabular text-slate-900 dark:text-white">{fmtTHB(topClosureCard.debt.balance)}</strong>{' '}
                  (ดอกเบี้ย {fmtNumber(topClosureCard.debt.apr, 1)}%/ปี) ถ้าปิดใบนี้จบจะประหยัดดอกเบี้ยได้ปีละ{' '}
                  <strong className="num-tabular text-emerald-700 dark:text-emerald-400">
                    {fmtTHB(topClosureCard.annualInterestSaved)}
                  </strong>{' '}
                  และเพิ่มวงเงินกู้ซื้อรถได้อีก{' '}
                  <strong className="num-tabular text-teal-700 dark:text-teal-400">
                    +{fmtTHB(topClosureCard.extraCarLoanUnlocked)}
                  </strong>
                </p>
              </>
            ) : (
              <>
                <h2 className="text-lg font-bold text-emerald-700 dark:text-emerald-400">
                  คุณไม่มีหนี้ค้างชำระแล้ว
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  เพิ่มบัญชีหนี้หากต้องการเริ่มวางแผน หรือไปเช็กวงเงินกู้ซื้อรถได้เลยครับ
                </p>
              </>
            )}
          </div>
          <div>
            <button
              type="button"
              onClick={() => onOpenCarPlan('cards')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
            >
              เทียบทุกใบว่าปิดตัวไหนคุ้มและดีต่อบูโร
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Card 2: Can I buy a car right now with this remaining debt? */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-teal-700 dark:text-teal-400">
              <Car className="w-4 h-4 shrink-0" />
              <span>มีหนี้คงเหลือ {fmtTHB(metrics.totalDebt)} — กู้ซื้อรถได้เท่าไร?</span>
            </div>
            {carAffordNow.canBorrowToday ? (
              <>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white num-tabular">
                  วันนี้กู้ซื้อรถได้สูงสุด {fmtTHB(carAffordNow.maxCarPrice)}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  จัดไฟแนนซ์ผ่านประมาณ{' '}
                  <strong className="num-tabular text-teal-700 dark:text-teal-400">
                    {fmtTHB(carAffordNow.maxLoanAmt)}
                  </strong>{' '}
                  · เตรียมเงินดาวน์{' '}
                  <strong className="num-tabular text-slate-900 dark:text-white">
                    {fmtTHB(carAffordNow.requiredDownForMaxCar)}
                  </strong>{' '}
                  ({carConfig.downPct}%) · ผ่อนสูงสุด {fmtTHB(carAffordNow.maxCarMonthly)}/ด.
                </p>
              </>
            ) : (
              <>
                <h2 className="text-lg font-bold text-rose-600 dark:text-rose-400">
                  วันนี้ยังกู้ซื้อรถไม่ผ่าน (ภาระหนี้บัตรยังสูงเกินเกณฑ์แบงก์)
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  ต้องลดหนี้บัตรลงก่อนประมาณ{' '}
                  <strong className="num-tabular text-slate-900 dark:text-white">
                    {fmtTHB(carAffordNow.approxCardDebtToClear)}
                  </strong>{' '}
                  เพื่อให้เหลือพื้นที่ผ่อนรถ (หรือกดลองเลื่อนดูว่าถ้าลดหนี้เหลือเท่าไรจะเริ่มกู้ผ่าน)
                </p>
              </>
            )}
          </div>
          <div>
            <button
              type="button"
              onClick={() => onOpenCarPlan('car')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
            >
              ลองคำนวณวงเงินกู้รถ &amp; เงินดาวน์แบบละเอียด
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* KPI Summary Grid */}
      <section aria-label="ตัวชี้วัดหนี้สินหลัก">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
          <div className="p-5 space-y-1.5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              หนี้คงเหลือรวมทั้งหมด
            </div>
            <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white num-tabular">
              {fmtTHB(metrics.totalDebt)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              ค้างอยู่ {metrics.activeCount} บัญชี จากทั้งหมด {debts.length} รายการ
            </div>
          </div>

          <div className="p-5 space-y-1.5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              ต้องจ่ายขั้นต่ำรวม / เดือน
            </div>
            <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white num-tabular">
              {fmtTHB(metrics.totalMinPayment)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 num-tabular">
              {monthlySurplus >= 0 ? (
                <span className="text-emerald-700 dark:text-emerald-400">
                  เหลือเงินโปะเพิ่ม {fmtTHB(monthlySurplus)}/ด. ({fmtNumber(budgetCoveragePct, 0)}% ของงบ)
                </span>
              ) : (
                <span className="text-rose-600 dark:text-rose-400">
                  เกินงบที่ตั้งไว้ {fmtTHB(Math.abs(monthlySurplus))}/ด.
                </span>
              )}
            </div>
          </div>

          <div className="p-5 space-y-1.5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              ดอกเบี้ยที่เสียไป / เดือน
            </div>
            <div className="text-2xl font-bold tracking-tight text-rose-600 dark:text-rose-400 num-tabular">
              {fmtTHB(metrics.monthlyInterestBurn)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 num-tabular">
              เฉลี่ยวันละ {fmtTHB(metrics.dailyInterestBurn)} · ปีละ{' '}
              {fmtTHB(metrics.monthlyInterestBurn * 12)}
            </div>
          </div>

          <div className="p-5 space-y-1.5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              ดอกเบี้ยเฉลี่ยต่อปี
            </div>
            <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white num-tabular">
              {fmtNumber(metrics.weightedApr, 1)}%
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 num-tabular">
              ภาระหนี้ที่แบงก์นับเวลากู้: {fmtTHB(metrics.bankMonthlyBurden)}/ด.
            </div>
          </div>
        </div>
      </section>

      {/* Debt Accounts Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              บัญชีหนี้ทั้งหมด
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              เรียงลำดับตามดอกเบี้ยสูงสุดเพื่อช่วยจัดลำดับการโปะแบบ Avalanche
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ค้นหาชื่อบัญชี หรือธนาคาร..."
                aria-label="ค้นหาบัญชีหนี้"
                className="w-full sm:w-56 pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
            </div>

            <div className="inline-flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                aria-label="เรียงลำดับบัญชีหนี้"
                className="text-xs font-medium bg-transparent text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="apr_desc">ดอกเบี้ยสูงสุด (Avalanche)</option>
                <option value="balance_asc">ยอดหนี้น้อยสุด (Snowball)</option>
                <option value="balance_desc">ยอดหนี้มากสุด</option>
                <option value="due_asc">วันครบกำหนดใกล้สุด</option>
              </select>
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        {availableTypes.length > 1 && (
          <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 flex items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setTypeFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                typeFilter === 'all'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              ทั้งหมด ({debts.length})
            </button>
            {availableTypes.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setTypeFilter(type)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === type
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {DEBT_TYPE_META[type].label}
              </button>
            ))}
          </div>
        )}

        {/* Populated vs Empty */}
        {debts.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-3">
            <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 mx-auto flex items-center justify-center">
              <CreditCard className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                ยังไม่มีบัญชีหนี้ในระบบ
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                เพิ่มบัตรเครดิต บัตรกดเงินสด หรือสินเชื่อของคุณเพื่อเริ่มคำนวณแผนปลดหนี้และประเมิน DSR กู้ซื้อรถ
              </p>
            </div>
            <button
              type="button"
              onClick={onAddDebt}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white transition-colors"
            >
              <Plus className="w-4 h-4" />
              เพิ่มบัญชีหนี้แรก
            </button>
          </div>
        ) : filteredDebts.length === 0 ? (
          <div className="py-10 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
            ไม่พบบัญชีที่ตรงกับคำค้นหา "{searchTerm}"
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                  <th className="py-3 pl-5 pr-3">บัญชี / สถาบันการเงิน</th>
                  <th className="py-3 px-3 text-right">ยอดคงเหลือ</th>
                  <th className="py-3 px-3 text-right">ดอกเบี้ย/ปี</th>
                  <th className="py-3 px-3 text-right">ดอกเบี้ย/ด.</th>
                  <th className="py-3 px-3 text-right">ขั้นต่ำ/ด.</th>
                  <th className="py-3 px-3 text-right">ครบกำหนด</th>
                  <th className="py-3 pl-3 pr-5 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80 text-sm">
                {filteredDebts.map((debt, index) => {
                  const bank = getBankMeta(debt.institution);
                  const monthlyInt = debt.balance * (debt.apr / 100 / 12);
                  const isPaidThisMonth = debt.paidMonths.includes(currentMonthKey);
                  const isHighApr = debt.apr >= 20;
                  const isCleared = debt.balance <= 0;

                  return (
                    <tr
                      key={debt.id}
                      className="hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 pl-5 pr-3">
                        <div className="flex items-center gap-3 min-w-[210px]">
                          <div
                            className="w-9 h-9 rounded-lg flex items-center justify-center text-[11px] font-bold text-white shrink-0 num-tabular"
                            style={{ backgroundColor: bank.accent }}
                          >
                            {bank.code}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className={`font-semibold truncate ${
                                  isCleared
                                    ? 'line-through text-slate-400 dark:text-slate-500'
                                    : 'text-slate-900 dark:text-white'
                                }`}
                              >
                                {debt.name}
                              </span>
                              {sortBy === 'apr_desc' && index === 0 && !isCleared && (
                                <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400 whitespace-nowrap shrink-0">
                                  · เป้าหมายโปะอันดับ 1
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {debt.institution} · {DEBT_TYPE_META[debt.type].label}
                              {isCleared
                                ? ' · ปิดยอดครบแล้ว'
                                : isPaidThisMonth
                                  ? ' · จ่ายรอบเดือนนี้แล้ว'
                                  : ''}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-right font-semibold text-slate-900 dark:text-white num-tabular whitespace-nowrap">
                        {fmtTHB(debt.balance)}
                      </td>

                      <td
                        className={`py-3.5 px-3 text-right font-semibold num-tabular whitespace-nowrap ${
                          isHighApr
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {fmtNumber(debt.apr, 2)}%
                      </td>

                      <td className="py-3.5 px-3 text-right text-slate-600 dark:text-slate-400 num-tabular whitespace-nowrap">
                        {fmtTHB(monthlyInt)}
                      </td>

                      <td className="py-3.5 px-3 text-right text-slate-700 dark:text-slate-300 num-tabular whitespace-nowrap">
                        {fmtTHB(debt.minPayment)}
                      </td>

                      <td className="py-3.5 px-3 text-right text-slate-600 dark:text-slate-400 num-tabular whitespace-nowrap">
                        วันที่ {debt.dueDay}
                      </td>

                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenPayment(debt)}
                            disabled={isCleared}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                          >
                            <Wallet className="w-3.5 h-3.5" />
                            บันทึกจ่าย
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditDebt(debt)}
                            aria-label={`แก้ไข ${debt.name}`}
                            className="p-2 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteDebt(debt)}
                            aria-label={`ลบ ${debt.name}`}
                            className="p-2 rounded-md text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Monthly Progress Snapshot Chart */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              ประวัติความคืบหน้าการลดหนี้รายเดือน
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 num-tabular">
              {snapshots.length >= 2
                ? totalReduced >= 0
                  ? `ลดหนี้สะสมไปแล้ว ${fmtTHB(totalReduced)} จากจุดเริ่มต้น ${fmtTHB(snapshots[0].total)}`
                  : `ยอดหนี้เพิ่มขึ้น ${fmtTHB(Math.abs(totalReduced))} จากจุดเริ่มต้น`
                : 'บันทึกยอดคงเหลือทุกสิ้นเดือนเพื่อติดตามกราฟขาลงสู่เป้าหมาย ฿0'}
            </p>
          </div>

          <button
            type="button"
            onClick={onSaveSnapshot}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Camera className="w-3.5 h-3.5" />
            บันทึกยอดเดือนนี้ ({fmtTHB(metrics.totalDebt)})
          </button>
        </div>

        {chartData.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
            ยังไม่มีประวัติรายเดือน กดปุ่ม "บันทึกยอดเดือนนี้" เพื่อเริ่มสร้างกราฟความคืบหน้า
          </div>
        ) : (
          <>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="debtProgressGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0D9488" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#0D9488" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={isDark ? '#1E293B' : '#E2E8F0'}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: isDark ? '#94A3B8' : '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => `฿${Math.round(v / 1000)}k`}
                    tick={{ fontSize: 12, fill: isDark ? '#94A3B8' : '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    width={64}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [fmtTHB(Number(value) || 0), 'ยอดหนี้รวม']}
                    contentStyle={{
                      backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                      borderColor: isDark ? '#334155' : '#E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="#0D9488"
                    strokeWidth={2.5}
                    fill="url(#debtProgressGrad)"
                    activeDot={{ r: 5, fill: '#0D9488' }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
              {snapshots.map((s) => (
                <div key={s.id} className="inline-flex items-center gap-2 num-tabular">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{s.label}</span>
                  <span>{fmtTHB(s.total)}</span>
                  <button
                    type="button"
                    onClick={() => onDeleteSnapshot(s.id)}
                    aria-label={`ลบประวัติ ${s.label}`}
                    className="text-slate-400 hover:text-rose-500 transition-colors"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
};
