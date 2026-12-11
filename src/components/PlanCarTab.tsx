import React, { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
} from 'lucide-react';
import {
  CarConfig,
  DebtAccount,
  DEBT_TYPE_META,
  PayoffStrategy,
  TrueCostConfig,
} from '../types';
import {
  calcBankDebtBurden,
  calcCarMonthly,
  calcPortfolioMetrics,
  estimateCarAffordabilityFromDebt,
  evaluateCarReadiness,
  fmtNumber,
  fmtTHB,
  rankCardClosurePriority,
  simulatePayoffDetailed,
} from '../lib/financeEngine';

export type PlanSubTab = 'car' | 'cards' | 'plan';

interface PlanCarTabProps {
  debts: DebtAccount[];
  monthlyBudget: number;
  strategy: PayoffStrategy;
  downSplitPct: number;
  carConfig: CarConfig;
  trueCostConfig: TrueCostConfig;
  isDark: boolean;
  initialSubTab?: PlanSubTab;
  onUpdatePlan: (next: {
    monthlyBudget: number;
    strategy: PayoffStrategy;
    downSplitPct: number;
  }) => void;
  onUpdateCarConfig: (next: CarConfig) => void;
  onUpdateTrueCostConfig: (next: TrueCostConfig) => void;
}

export const PlanCarTab: React.FC<PlanCarTabProps> = ({
  debts,
  monthlyBudget,
  strategy,
  downSplitPct,
  carConfig,
  trueCostConfig,
  isDark,
  initialSubTab = 'car',
  onUpdatePlan,
  onUpdateCarConfig,
  onUpdateTrueCostConfig,
}) => {
  const [subTab, setSubTab] = useState<PlanSubTab>(initialSubTab);
  const [lumpSum, setLumpSum] = useState(0);
  const [lumpMonth, setLumpMonth] = useState(3);
  const [showSchedule, setShowSchedule] = useState(false);
  const [affordMode, setAffordMode] = useState<'today' | 'month24' | 'custom'>('today');
  const [customRemainingDebt, setCustomRemainingDebt] = useState<number>(200000);
  const [closureGoal, setClosureGoal] = useState<'balanced' | 'interest' | 'dsr'>('balanced');

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const metrics = useMemo(() => calcPortfolioMetrics(debts), [debts]);
  const surplusAfterMin = Math.max(0, monthlyBudget - metrics.totalMinPayment);
  const monthlyDownSaving = Math.round(surplusAfterMin * (downSplitPct / 100));
  const debtOnlyBudget = Math.max(metrics.totalMinPayment, monthlyBudget - monthlyDownSaving);

  const minSim = useMemo(
    () => simulatePayoffDetailed(debts, metrics.totalMinPayment, strategy, 0, 1, true),
    [debts, metrics.totalMinPayment, strategy]
  );

  const avalancheSim = useMemo(
    () => simulatePayoffDetailed(debts, debtOnlyBudget, 'avalanche', lumpSum, lumpMonth, false),
    [debts, debtOnlyBudget, lumpSum, lumpMonth]
  );

  const snowballSim = useMemo(
    () => simulatePayoffDetailed(debts, debtOnlyBudget, 'snowball', lumpSum, lumpMonth, false),
    [debts, debtOnlyBudget, lumpSum, lumpMonth]
  );

  const activeSim = strategy === 'avalanche' ? avalancheSim : snowballSim;
  const interestSaved = Math.max(0, minSim.totalInterest - activeSim.totalInterest);
  const monthsSaved = Math.max(0, minSim.months - activeSim.months);
  const downFundAt24 = monthlyDownSaving * 24;

  const payoffChartData = useMemo(() => {
    const horizon = Math.min(
      60,
      Math.max(24, activeSim.series.length - 1, Math.min(60, minSim.series.length - 1))
    );
    const rows = [];
    for (let m = 0; m <= horizon; m += 1) {
      rows.push({
        month: m,
        minOnly: Math.round(minSim.series[Math.min(m, minSim.series.length - 1)] ?? 0),
        avalanche: Math.round(
          avalancheSim.series[Math.min(m, avalancheSim.series.length - 1)] ?? 0
        ),
        snowball: Math.round(snowballSim.series[Math.min(m, snowballSim.series.length - 1)] ?? 0),
      });
    }
    return rows;
  }, [minSim, avalancheSim, snowballSim, activeSim]);

  const carPayment = useMemo(() => calcCarMonthly(carConfig), [carConfig]);
  const currentBankBurden = useMemo(() => calcBankDebtBurden(debts), [debts]);
  const projectedDebtRatio24 = metrics.totalDebt > 0 ? activeSim.balAt24 / metrics.totalDebt : 0;
  const projectedBankBurden24 = currentBankBurden * projectedDebtRatio24;

  const effectiveBurdenRatio =
    metrics.totalDebt > 0 ? currentBankBurden / metrics.totalDebt : 0.1;

  const activeScenarioDebt =
    affordMode === 'today'
      ? metrics.totalDebt
      : affordMode === 'month24'
        ? activeSim.balAt24
        : customRemainingDebt;

  const activeScenarioBurden =
    affordMode === 'today'
      ? currentBankBurden
      : affordMode === 'month24'
        ? projectedBankBurden24
        : customRemainingDebt * effectiveBurdenRatio;

  const carAffordability = useMemo(
    () => estimateCarAffordabilityFromDebt(carConfig, activeScenarioBurden),
    [carConfig, activeScenarioBurden]
  );

  const activeReadiness = useMemo(
    () =>
      evaluateCarReadiness(
        carConfig.monthlyIncome,
        carConfig.annualBonus,
        activeScenarioBurden,
        carPayment.monthly,
        carConfig.downPct,
        activeScenarioDebt
      ),
    [carConfig, activeScenarioBurden, carPayment.monthly, activeScenarioDebt]
  );

  const rankedClosures = useMemo(
    () => rankCardClosurePriority(debts, carConfig, closureGoal),
    [debts, carConfig, closureGoal]
  );

  // Visual DSR bar proportions
  const debtBarPct = Math.min(100, carAffordability.currentDebtDsr);
  const carBarPct =
    carAffordability.effIncome > 0
      ? Math.min(100 - debtBarPct, (carPayment.monthly / carAffordability.effIncome) * 100)
      : 0;

  // True Car Cashflow
  const monthlyInsurance = trueCostConfig.insuranceAnnual / 12;
  const totalCarRunningCost =
    carPayment.monthly +
    monthlyInsurance +
    trueCostConfig.fuelMonthly +
    trueCostConfig.maintenanceMonthly;
  const totalOutflowAt24 =
    totalCarRunningCost + projectedBankBurden24 + trueCostConfig.personalExpenses;
  const netCashflowAt24 = carAffordability.effIncome - totalOutflowAt24;

  return (
    <div className="space-y-6">
      {/* Clean 3-Step Guided Switcher so the screen never feels overwhelming */}
      <div
        role="tablist"
        aria-label="เลือกเครื่องมือวางแผน"
        className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'car'}
          onClick={() => setSubTab('car')}
          className={`flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
            subTab === 'car'
              ? 'bg-teal-600 text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Car className="w-4 h-4 shrink-0" />
          1. เช็กกู้รถ &amp; เงินดาวน์
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'cards'}
          onClick={() => setSubTab('cards')}
          className={`flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
            subTab === 'cards'
              ? 'bg-teal-600 text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <ShieldCheck className="w-4 h-4 shrink-0" />
          2. ปิดบัตรใบไหนคุ้มสุด
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'plan'}
          onClick={() => setSubTab('plan')}
          className={`flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
            subTab === 'plan'
              ? 'bg-teal-600 text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <TrendingDown className="w-4 h-4 shrink-0" />
          3. แผนโปะหนี้ &amp; ค่าใช้จ่ายรถ
        </button>
      </div>

      {/* ===================================================================== */}
      {/* SUB-TAB 1: PLAIN-THAI CAR LOAN & DOWN PAYMENT ESTIMATOR               */}
      {/* ===================================================================== */}
      {subTab === 'car' && (
        <div className="space-y-6">
          {/* Scenario Selector */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  มีหนี้คงเหลือเท่านี้ กู้ซื้อรถได้กี่บาท และต้องดาวน์เท่าไร?
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  เลือกดูจากยอดหนี้วันนี้ หนี้ในอีก 2 ปี หรือเลื่อนปรับยอดหนี้เองเพื่อดูจุดที่เริ่มกู้ผ่าน
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg self-start">
                <button
                  type="button"
                  onClick={() => setAffordMode('today')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    affordMode === 'today'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  หนี้วันนี้ ({fmtTHB(metrics.totalDebt)})
                </button>
                <button
                  type="button"
                  onClick={() => setAffordMode('month24')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    affordMode === 'month24'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  หนี้อีก 2 ปี ({fmtTHB(activeSim.balAt24)})
                </button>
                <button
                  type="button"
                  onClick={() => setAffordMode('custom')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    affordMode === 'custom'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  ลองปรับยอดหนี้เอง
                </button>
              </div>
            </div>

            {affordMode === 'custom' && (
              <div className="p-4 rounded-xl bg-teal-50/50 dark:bg-teal-950/30 border border-teal-200/70 dark:border-teal-900/60 grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    ถ้าฉันลดหนี้เหลือ (บาท)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={5000000}
                    step={10000}
                    value={customRemainingDebt}
                    onChange={(e) =>
                      setCustomRemainingDebt(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full px-3 py-2 text-sm font-semibold num-tabular bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                  />
                </label>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300 num-tabular">
                    <span>เลื่อนดูผลลัพธ์ทันที</span>
                    <span className="font-semibold text-teal-700 dark:text-teal-400">
                      หนี้ {fmtTHB(customRemainingDebt)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1000000, metrics.totalDebt)}
                    step={10000}
                    value={Math.min(Math.max(1000000, metrics.totalDebt), customRemainingDebt)}
                    onChange={(e) => setCustomRemainingDebt(Number(e.target.value))}
                    aria-label="เลื่อนปรับยอดหนี้คงเหลือจำลอง"
                    className="w-full accent-teal-600 cursor-pointer"
                  />
                </div>
              </div>
            )}

            {/* Main 2-Column Interactive Area: Left Inputs / Right Clear Answer */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Left: Clear Answer Box First on Mobile, Right on Desktop */}
              <div className="lg:col-span-6 lg:order-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-5 flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  {/* Verdict Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        ผลการประเมินเบื้องต้น (เมื่อมีหนี้ {fmtTHB(activeScenarioDebt)})
                      </div>
                      <div className="flex items-center gap-2">
                        {activeReadiness.status === 'ready' ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : activeReadiness.status === 'borderline' ? (
                          <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                        ) : (
                          <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                        )}
                        <span
                          className={`text-lg font-bold ${
                            activeReadiness.status === 'ready'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : activeReadiness.status === 'borderline'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {carAffordability.canBorrowToday
                            ? activeReadiness.verdictLabel
                            : 'ยังไม่เหลือวงเงินกู้รถ'}
                        </span>
                      </div>
                    </div>
                    <div className="text-right num-tabular">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">คะแนนความพร้อม</div>
                      <div className="text-xl font-bold text-slate-900 dark:text-white">
                        {activeReadiness.score}/100
                      </div>
                    </div>
                  </div>

                  {/* 3 Big Clear Numbers */}
                  {carAffordability.canBorrowToday ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          กู้ไฟแนนซ์ได้สูงสุด
                        </div>
                        <div className="text-xl font-bold text-teal-700 dark:text-teal-400 num-tabular mt-0.5">
                          {fmtTHB(carAffordability.maxLoanAmt)}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 num-tabular mt-0.5">
                          ผ่อนได้ไม่เกิน {fmtTHB(carAffordability.maxCarMonthly)}/ด.
                        </div>
                      </div>

                      <div className="p-3.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          ซื้อรถได้สูงสุด (ดาวน์ {carConfig.downPct}%)
                        </div>
                        <div className="text-xl font-bold text-slate-900 dark:text-white num-tabular mt-0.5">
                          {fmtTHB(carAffordability.maxCarPrice)}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 num-tabular mt-0.5">
                          เตรียมเงินดาวน์ {fmtTHB(carAffordability.requiredDownForMaxCar)}
                        </div>
                      </div>

                      <div className="sm:col-span-2 p-3.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            สำหรับรถราคาที่คุณเล็งไว้ ({fmtTHB(carConfig.carPrice)})
                          </div>
                          <div className="text-sm font-bold text-slate-900 dark:text-white num-tabular mt-0.5">
                            {carAffordability.minDownForTargetCarAmt <= 0
                              ? 'วงเงินกู้ผ่านครอบคลุมราคารถนี้แล้ว'
                              : `ต้องดาวน์ขั้นต่ำ ${fmtTHB(carAffordability.minDownForTargetCarAmt)} (${fmtNumber(carAffordability.minDownForTargetCarPct, 1)}%)`}
                          </div>
                        </div>
                        <div className="text-left sm:text-right num-tabular">
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">ค่างวดรถคันนี้</div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            {fmtTHB(carPayment.monthly)}/เดือน
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 space-y-2 text-xs text-rose-800 dark:text-rose-200 leading-relaxed">
                      <div className="font-semibold text-sm">
                        ทำไมถึงยังกู้ไม่ผ่านที่ยอดหนี้ {fmtTHB(activeScenarioDebt)}?
                      </div>
                      <p>
                        แบงก์นับภาระหนี้เดิมของคุณเดือนละ{' '}
                        <strong className="num-tabular">{fmtTHB(activeScenarioBurden)}</strong>{' '}
                        (คิดเป็น {fmtNumber(carAffordability.currentDebtDsr, 0)}% ของรายได้)
                        ซึ่งเกินเพดานที่แบงก์รับได้ ({carAffordability.maxDsr}%) อยู่{' '}
                        <strong className="num-tabular">{fmtTHB(carAffordability.excessBurdenMonthly)}/ด.</strong>
                      </p>
                      <p>
                        <strong>ทางแก้:</strong> ลดหนี้บัตรลงอีกประมาณ{' '}
                        <strong className="num-tabular">{fmtTHB(carAffordability.approxCardDebtToClear)}</strong>{' '}
                        หรือกดปุ่ม <strong>"หนี้อีก 2 ปี"</strong> ด้านบนเพื่อดูตอนหนี้ลดแล้วครับ
                      </p>
                    </div>
                  )}
                </div>

                {/* Visual Simple DSR Bar */}
                <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      สัดส่วนหนี้ต่อรายได้ (แบงก์ให้ไม่เกิน {carAffordability.maxDsr}%)
                    </span>
                    <span
                      className={`font-bold num-tabular ${
                        activeReadiness.dsr <= carAffordability.maxDsr
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      รวม {fmtNumber(activeReadiness.dsr, 0)}%
                    </span>
                  </div>
                  <div className="h-3 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
                    <div
                      className="h-full bg-slate-600 dark:bg-slate-400 transition-all"
                      style={{ width: `${Math.min(100, debtBarPct)}%` }}
                      title={`หนี้เดิม ${fmtNumber(carAffordability.currentDebtDsr, 1)}%`}
                    />
                    <div
                      className={`h-full transition-all ${
                        activeReadiness.dsr <= carAffordability.maxDsr
                          ? 'bg-teal-500'
                          : 'bg-rose-500'
                      }`}
                      style={{ width: `${Math.min(100 - Math.min(100, debtBarPct), carBarPct)}%` }}
                      title={`ค่างวดรถ ${fmtNumber(carBarPct, 1)}%`}
                    />
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 num-tabular">
                    <span>สีเทา = หนี้เดิม ({fmtTHB(activeScenarioBurden)}/ด.)</span>
                    <span>สีเขียว/แดง = ค่างวดรถ ({fmtTHB(carPayment.monthly)}/ด.)</span>
                  </div>
                </div>
              </div>

              {/* Right / Left Form Inputs */}
              <div className="lg:col-span-6 lg:order-1 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      รายได้ประจำต่อเดือน (บาท)
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={carConfig.monthlyIncome}
                      onChange={(e) =>
                        onUpdateCarConfig({
                          ...carConfig,
                          monthlyIncome: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full px-3 py-2 text-sm num-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      โบนัส / รายได้เสริมต่อปี (บาท)
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={5000}
                      value={carConfig.annualBonus}
                      onChange={(e) =>
                        onUpdateCarConfig({
                          ...carConfig,
                          annualBonus: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full px-3 py-2 text-sm num-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      ราคารถที่อยากได้ (บาท)
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={50000}
                      value={carConfig.carPrice}
                      onChange={(e) =>
                        onUpdateCarConfig({
                          ...carConfig,
                          carPrice: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full px-3 py-2 text-sm num-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      เงินดาวน์ (%) · {fmtTHB(carPayment.downAmt)}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      step={5}
                      value={carConfig.downPct}
                      onChange={(e) =>
                        onUpdateCarConfig({
                          ...carConfig,
                          downPct: Math.min(90, Math.max(0, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-full px-3 py-2 text-sm num-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      ประเภทรถ
                    </span>
                    <select
                      value={carConfig.carType}
                      onChange={(e) =>
                        onUpdateCarConfig({
                          ...carConfig,
                          carType: e.target.value === 'used' ? 'used' : 'new',
                        })
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                    >
                      <option value="new">รถใหม่ป้ายแดง</option>
                      <option value="used">รถมือสอง (บวก VAT 7%)</option>
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      ระยะเวลาผ่อน
                    </span>
                    <select
                      value={carConfig.carTerm}
                      onChange={(e) =>
                        onUpdateCarConfig({
                          ...carConfig,
                          carTerm: Number(e.target.value) || 60,
                        })
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                    >
                      <option value={48}>48 งวด (4 ปี)</option>
                      <option value={60}>60 งวด (5 ปี)</option>
                      <option value={72}>72 งวด (6 ปี)</option>
                      <option value={84}>84 งวด (7 ปี)</option>
                    </select>
                  </label>
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-600 dark:text-slate-400">ดอกเบี้ยรถ/ปี:</span>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      step={0.05}
                      value={carConfig.carRate}
                      onChange={(e) =>
                        onUpdateCarConfig({
                          ...carConfig,
                          carRate: Math.min(20, Math.max(0, Number(e.target.value) || 0)),
                        })
                      }
                      aria-label="ดอกเบี้ยรถต่อปี"
                      className="w-20 px-2.5 py-1 text-xs font-semibold num-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-white"
                    />
                    <span className="text-xs text-slate-500">%</span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[
                      { label: 'กรุงศรี 1.98%', rate: 1.98 },
                      { label: 'SCB 2.20%', rate: 2.2 },
                      { label: 'ttb 2.75%', rate: 2.75 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => onUpdateCarConfig({ ...carConfig, carRate: preset.rate })}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                          Math.abs(carConfig.carRate - preset.rate) < 0.01
                            ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Down Payment Comparison Table (Only when borrowable) */}
            {carAffordability.canBorrowToday && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  ตารางเทียบง่ายๆ: ถ้าดาวน์แต่ละระดับ จะซื้อรถได้ราคาสูงสุดกี่บาท?
                </h3>
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 pl-4 pr-3">วางเงินดาวน์</th>
                        <th className="py-2.5 px-3 text-right">ซื้อรถได้สูงสุด</th>
                        <th className="py-2.5 px-3 text-right">เงินดาวน์ที่ต้องมี</th>
                        <th className="py-2.5 px-3 text-right">ยอดกู้ไฟแนนซ์</th>
                        <th className="py-2.5 pl-3 pr-4 text-right">เลือกทดลอง</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                      {carAffordability.tiers.map((tier) => (
                        <tr
                          key={tier.downPct}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-2.5 pl-4 pr-3 font-semibold text-slate-900 dark:text-white num-tabular">
                            ดาวน์ {tier.downPct}%
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-teal-700 dark:text-teal-400 num-tabular">
                            {fmtTHB(tier.maxCarPrice)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300 num-tabular">
                            {fmtTHB(tier.downAmt)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-600 dark:text-slate-400 num-tabular">
                            {fmtTHB(tier.loanAmt)}
                          </td>
                          <td className="py-2.5 pl-3 pr-4 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateCarConfig({
                                  ...carConfig,
                                  carPrice: Math.round(tier.maxCarPrice / 10000) * 10000,
                                  downPct: tier.downPct,
                                })
                              }
                              className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                            >
                              ลองราคานี้
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 2: WHICH CARD TO CLOSE FIRST (SIMPLE RANKED CARDS + NCB TIPS) */}
      {/* ===================================================================== */}
      {subTab === 'cards' && (
        <div className="space-y-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  ควรปิดบัตรใบไหนก่อนให้คุ้มสุดและดีต่อเครดิตบูโร?
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  ระบบจัดอันดับบัตรของคุณให้ดูง่ายๆ เลือกเป้าหมายที่ต้องการได้เลย
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg self-start">
                <button
                  type="button"
                  onClick={() => setClosureGoal('balanced')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    closureGoal === 'balanced'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  แนะนำแบบสมดุล
                </button>
                <button
                  type="button"
                  onClick={() => setClosureGoal('interest')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    closureGoal === 'interest'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  เน้นประหยัดดอกเบี้ย
                </button>
                <button
                  type="button"
                  onClick={() => setClosureGoal('dsr')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    closureGoal === 'dsr'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  เน้นกู้ซื้อรถผ่านไว
                </button>
              </div>
            </div>

            {rankedClosures.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                ไม่มีบัญชีหนี้คงค้างให้จัดลำดับ
              </div>
            ) : (
              <div className="space-y-3">
                {rankedClosures.map((item, idx) => (
                  <div
                    key={item.debt.id}
                    className={`p-4 rounded-xl border transition-colors space-y-3 ${
                      idx === 0
                        ? 'border-teal-500/60 bg-teal-50/40 dark:bg-teal-950/25'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-teal-700 dark:text-teal-400 num-tabular">
                            อันดับ {idx + 1}
                          </span>
                          <span className="text-base font-bold text-slate-900 dark:text-white">
                            {item.debt.name}
                          </span>
                          {idx === 0 && (
                            <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                              · แนะนำปิดใบนี้ก่อน
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 num-tabular">
                          {item.debt.institution} · {DEBT_TYPE_META[item.debt.type].label} · ยอดค้าง{' '}
                          {fmtTHB(item.debt.balance)} · ดอกเบี้ย {fmtNumber(item.debt.apr, 1)}%/ปี
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          ปิดใบนี้แล้วประหยัดดอกเบี้ย
                        </div>
                        <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400 num-tabular">
                          {fmtTHB(item.annualInterestSaved)} / ปี
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          กู้ซื้อรถได้วงเงินเพิ่มทันที
                        </div>
                        <div className="text-sm font-bold text-teal-700 dark:text-teal-400 num-tabular">
                          +{fmtTHB(item.extraCarLoanUnlocked)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          ลดภาระที่แบงก์นับ
                        </div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white num-tabular">
                          -{fmtTHB(item.dsrBurdenFreed)} / เดือน
                        </div>
                      </div>
                    </div>

                    <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed bg-white/80 dark:bg-slate-900/70 p-3 rounded-lg border border-slate-200/70 dark:border-slate-800">
                      <strong className="text-slate-900 dark:text-white">
                        ผลต่อเครดิตบูโร: {item.ncbImpactLabel}
                      </strong>{' '}
                      — {item.ncbActionAdvice}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Simple NCB Tips Box */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <div className="font-bold text-slate-900 dark:text-white text-sm">
                จำง่ายๆ 3 ข้อ เพื่อให้คะแนนเครดิตบูโรสวยก่อนกู้รถ
              </div>
              <div>
                <strong>1. ปิดบัตรกดเงินสดให้หมดก่อน:</strong> เพราะดอกเบี้ยแพงสุด (25%) และแบงก์มองว่าเสี่ยงกว่าบัตรเครดิต ปิดจบแล้วขอใบปิดบัญชี (บูโรจะขึ้นสถานะ 11)
              </div>
              <div>
                <strong>2. บัตรเครดิตเคลียร์ยอดให้เป็น 0 แต่ไม่ต้องยกเลิกใบเก่าสุด:</strong> การลดหนี้บัตรเครดิตช่วยให้กู้รถได้วงเงินเพิ่มแรงกว่าบัตรกดเงินสด 2 เท่า และควรเก็บบัตรใบที่ถือมานานที่สุดไว้ใช้เล็กน้อยแล้วจ่ายเต็ม เพื่อเก็บประวัติจ่ายตรงเวลา (สถานะ 10)
              </div>
              <div>
                <strong>3. ปิดหนี้แล้วรอ 30–45 วันค่อยยื่นกู้:</strong> เพื่อให้ข้อมูลอัปเดตในระบบเครดิตบูโร (หรือขอใบยืนยันปิดบัญชีแนบตอนยื่นไฟแนนซ์)
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 3: PAYOFF PLAN, BONUS SIMULATOR & TRUE CAR EXPENSES           */}
      {/* ===================================================================== */}
      {subTab === 'plan' && (
        <div className="space-y-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  วางแผนโปะหนี้ &amp; แบ่งเงินเก็บดาวน์รถ
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  ตั้งงบจ่ายต่อเดือนเพื่อดูว่าจะหมดหนี้เดือนไหน และประหยัดดอกเบี้ยได้กี่บาท
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg self-start">
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePlan({ monthlyBudget, strategy: 'avalanche', downSplitPct })
                  }
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    strategy === 'avalanche'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  ปิดดอกแพงก่อน (ประหยัดสุด)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePlan({ monthlyBudget, strategy: 'snowball', downSplitPct })
                  }
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    strategy === 'snowball'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  ปิดยอดเล็กก่อน (จบไวมีกำลังใจ)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  งบจ่ายหนี้ + เก็บดาวน์รวม/เดือน
                </span>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={monthlyBudget}
                  onChange={(e) =>
                    onUpdatePlan({
                      monthlyBudget: Math.max(0, Number(e.target.value) || 0),
                      strategy,
                      downSplitPct,
                    })
                  }
                  className="w-full px-3 py-2 text-sm num-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 num-tabular">
                  ขั้นต่ำ {fmtTHB(metrics.totalMinPayment)} · ส่วนเกิน {fmtTHB(surplusAfterMin)}
                </span>
              </label>

              <div className="space-y-1">
                <div className="flex justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                  <span>แบ่งเงินส่วนเกิน</span>
                  <span className="num-tabular text-teal-700 dark:text-teal-400">
                    โปะหนี้ {100 - downSplitPct}% / ดาวน์ {downSplitPct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={downSplitPct}
                  onChange={(e) =>
                    onUpdatePlan({
                      monthlyBudget,
                      strategy,
                      downSplitPct: Number(e.target.value),
                    })
                  }
                  aria-label="สัดส่วนแบ่งเงินเก็บดาวน์รถ"
                  className="w-full accent-teal-600 mt-2 cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 num-tabular">
                  <span>จ่ายหนี้ {fmtTHB(debtOnlyBudget)}</span>
                  <span>เก็บดาวน์ {fmtTHB(monthlyDownSaving)}</span>
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  จำลองโปะเงินก้อน / โบนัส (บาท)
                </span>
                <input
                  type="number"
                  min={0}
                  step={5000}
                  value={lumpSum}
                  onChange={(e) => setLumpSum(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 text-sm num-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  โปะในเดือนที่ (นับจากนี้)
                </span>
                <input
                  type="number"
                  min={1}
                  max={48}
                  value={lumpMonth}
                  onChange={(e) =>
                    setLumpMonth(Math.min(48, Math.max(1, Number(e.target.value) || 1)))
                  }
                  className="w-full px-3 py-2 text-sm num-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
              <div className="p-4 space-y-1">
                <div className="text-xs text-slate-500 dark:text-slate-400">คาดว่าจะหมดหนี้ใน</div>
                <div className="text-lg font-bold text-slate-900 dark:text-white num-tabular">
                  {activeSim.paidOff ? `${activeSim.months} เดือน` : '> 10 ปี'}
                </div>
                <div className="text-xs text-teal-700 dark:text-teal-400">
                  {activeSim.debtFreeDateLabel}
                  {monthsSaved > 0 ? ` · เร็วขึ้น ${monthsSaved} ด.` : ''}
                </div>
              </div>

              <div className="p-4 space-y-1">
                <div className="text-xs text-slate-500 dark:text-slate-400">ประหยัดดอกเบี้ยได้</div>
                <div className="text-lg font-bold text-emerald-700 dark:text-emerald-400 num-tabular">
                  {fmtTHB(interestSaved)}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  เทียบกับการจ่ายแค่ขั้นต่ำ
                </div>
              </div>

              <div className="p-4 space-y-1">
                <div className="text-xs text-slate-500 dark:text-slate-400">หนี้คงเหลือตอนครบ 2 ปี</div>
                <div className="text-lg font-bold text-slate-900 dark:text-white num-tabular">
                  {fmtTHB(activeSim.balAt24)}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 num-tabular">
                  ถ้าจ่ายขั้นต่ำจะเหลือ {fmtTHB(minSim.balAt24)}
                </div>
              </div>

              <div className="p-4 space-y-1">
                <div className="text-xs text-slate-500 dark:text-slate-400">เงินดาวน์ที่เก็บได้ใน 2 ปี</div>
                <div className="text-lg font-bold text-slate-900 dark:text-white num-tabular">
                  {fmtTHB(downFundAt24)}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 num-tabular">
                  เป้าหมายเงินดาวน์ {fmtTHB(carPayment.downAmt)}
                </div>
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={payoffChartData} margin={{ top: 10, right: 16, left: 4, bottom: 0 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={isDark ? '#1E293B' : '#E2E8F0'}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="month"
                    tickFormatter={(v) => `ด.${v}`}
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
                    labelFormatter={(m) => `เดือนที่ ${m}`}
                    formatter={(value: unknown, name?: string | number) => [
                      fmtTHB(Number(value) || 0),
                      String(name ?? ''),
                    ]}
                    contentStyle={{
                      backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                      borderColor: isDark ? '#334155' : '#E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <ReferenceLine
                    x={24}
                    stroke={isDark ? '#64748B' : '#94A3B8'}
                    strokeDasharray="4 4"
                    label={{
                      value: 'ครบ 2 ปี',
                      position: 'insideTopRight',
                      fill: isDark ? '#CBD5E1' : '#475569',
                      fontSize: 11,
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="minOnly"
                    name="จ่ายแค่ขั้นต่ำ"
                    stroke="#94A3B8"
                    strokeDasharray="5 4"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="avalanche"
                    name="ปิดดอกแพงก่อน"
                    stroke="#0D9488"
                    strokeWidth={2.5}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="snowball"
                    name="ปิดยอดเล็กก่อน"
                    stroke="#D97706"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {activeSim.milestones.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    กำหนดการปิดบัตรทีละใบ
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowSchedule((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    {showSchedule ? 'ซ่อนตารางรายเดือน' : 'ดูรายละเอียดรายเดือน'}
                    {showSchedule ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {activeSim.milestones.map((m, idx) => (
                    <div
                      key={m.debtId}
                      className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          ปิดใบที่ {idx + 1} · ดอก {m.apr}%
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {m.debtName}
                        </div>
                      </div>
                      <div className="text-right shrink-0 num-tabular">
                        <div className="text-sm font-bold text-teal-700 dark:text-teal-400">
                          เดือนที่ {m.clearedMonth}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {m.clearedDateLabel}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {showSchedule && activeSim.schedule.length > 0 && (
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 px-3">เดือน</th>
                          <th className="py-2.5 px-3">โปะเพิ่มเข้าใบไหน</th>
                          <th className="py-2.5 px-3 text-right">เงินโปะเพิ่ม</th>
                          <th className="py-2.5 px-3 text-right">ดอกเบี้ย</th>
                          <th className="py-2.5 px-3 text-right">หนี้คงเหลือรวม</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                        {activeSim.schedule.map((row) => (
                          <tr key={row.month}>
                            <td className="py-2 px-3 font-medium text-slate-800 dark:text-slate-200 num-tabular whitespace-nowrap">
                              ด.{row.month} ({row.dateLabel})
                            </td>
                            <td className="py-2 px-3 text-slate-700 dark:text-slate-300">
                              {row.focusTargetName}
                            </td>
                            <td className="py-2 px-3 text-right text-teal-700 dark:text-teal-400 font-medium num-tabular">
                              {fmtTHB(row.extraApplied)}
                            </td>
                            <td className="py-2 px-3 text-right text-rose-600 dark:text-rose-400 num-tabular">
                              {fmtTHB(row.interestPaid)}
                            </td>
                            <td className="py-2 px-3 text-right font-semibold text-slate-900 dark:text-white num-tabular">
                              {fmtTHB(row.remainingTotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* True Car Running Cost */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                เช็กค่าใช้จ่ายรถทั้งหมดต่อเดือน (หลังออกรถแล้วจะเหลือเงินใช้เท่าไร?)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                รวมค่างวด ประกันชั้น 1 ค่าน้ำมัน/ไฟ EV ค่าซ่อมบำรุง และค่าใช้จ่ายส่วนตัว
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  ประกันชั้น 1 / ปี (บาท)
                </span>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={trueCostConfig.insuranceAnnual}
                  onChange={(e) =>
                    onUpdateTrueCostConfig({
                      ...trueCostConfig,
                      insuranceAnnual: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full px-3 py-2 text-sm num-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  ค่าน้ำมัน หรือ ค่าไฟ EV / เดือน
                </span>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={trueCostConfig.fuelMonthly}
                  onChange={(e) =>
                    onUpdateTrueCostConfig({
                      ...trueCostConfig,
                      fuelMonthly: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full px-3 py-2 text-sm num-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  ค่าบำรุงรักษา + ภาษีเฉลี่ย / เดือน
                </span>
                <input
                  type="number"
                  min={0}
                  step={200}
                  value={trueCostConfig.maintenanceMonthly}
                  onChange={(e) =>
                    onUpdateTrueCostConfig({
                      ...trueCostConfig,
                      maintenanceMonthly: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full px-3 py-2 text-sm num-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  ค่ากินอยู่ส่วนตัวอื่นๆ / เดือน
                </span>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={trueCostConfig.personalExpenses}
                  onChange={(e) =>
                    onUpdateTrueCostConfig({
                      ...trueCostConfig,
                      personalExpenses: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full px-3 py-2 text-sm num-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 border border-slate-200 dark:border-slate-800 rounded-lg divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
              <div className="p-4 space-y-1">
                <div className="text-xs text-slate-500 dark:text-slate-400">ค่ารถทั้งหมดต่อเดือน</div>
                <div className="text-lg font-bold text-slate-900 dark:text-white num-tabular">
                  {fmtTHB(totalCarRunningCost)}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 num-tabular">
                  ค่างวด {fmtTHB(carPayment.monthly)} + ค่าดูแล/น้ำมัน {fmtTHB(totalCarRunningCost - carPayment.monthly)}
                </div>
              </div>

              <div className="p-4 space-y-1">
                <div className="text-xs text-slate-500 dark:text-slate-400">รายจ่ายรวมทั้งหมด (เดือนที่ 24)</div>
                <div className="text-lg font-bold text-slate-900 dark:text-white num-tabular">
                  {fmtTHB(totalOutflowAt24)}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 num-tabular">
                  รวมหนี้เหลือ {fmtTHB(projectedBankBurden24)} + ส่วนตัว {fmtTHB(trueCostConfig.personalExpenses)}
                </div>
              </div>

              <div className="p-4 space-y-1">
                <div className="text-xs text-slate-500 dark:text-slate-400">เงินเหลือสุทธิต่อเดือน</div>
                <div
                  className={`text-lg font-bold num-tabular ${
                    netCashflowAt24 >= 10000
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : netCashflowAt24 >= 0
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {fmtTHB(netCashflowAt24)}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {netCashflowAt24 >= 10000
                    ? 'ผ่อนไหวสบาย ยังมีเงินเก็บเหลือต่อเดือน'
                    : netCashflowAt24 >= 0
                      ? 'ค่อนข้างตึงมือ แนะนำลดราคารถหรือเพิ่มดาวน์'
                      : 'รายจ่ายเกินรายได้ เสี่ยงช็อตเงิน'}
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
