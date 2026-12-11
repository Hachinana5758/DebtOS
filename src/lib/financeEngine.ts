import {
  BLUEPRINT_LIMITS,
  CarConfig,
  DebtAccount,
  DebtType,
  DEBT_TYPE_META,
  MonthlySnapshot,
  PaymentLog,
  PayoffStrategy,
  TrueCostConfig,
  WorkspaceState,
} from '../types';

const THAI_SHORT_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

export function fmtTHB(value: number): string {
  const rounded = Math.round(Number(value) || 0);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}฿${Math.abs(rounded).toLocaleString('th-TH')}`;
}

export function fmtNumber(value: number, decimals = 1): string {
  return (Number(value) || 0).toLocaleString('th-TH', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function getCurrentMonthKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getThaiMonthLabelFromDate(date = new Date()): string {
  const beShort = String(date.getFullYear() + 543).slice(-2);
  return `${THAI_SHORT_MONTHS[date.getMonth()]} ${beShort}`;
}

export function formatMonthKeyThai(monthKey: string): string {
  const parts = monthKey.split('-');
  if (parts.length !== 2) return monthKey;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  if (!Number.isFinite(year) || monthIdx < 0 || monthIdx > 11) return monthKey;
  return `${THAI_SHORT_MONTHS[monthIdx]} ${year + 543}`;
}

export function monthOffsetToThaiDate(monthsAhead: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + monthsAhead);
  return `${THAI_SHORT_MONTHS[d.getMonth()]} ${d.getFullYear() + 543}`;
}

export function getBankMeta(institution: string): { code: string; accent: string } {
  const s = (institution || '').toLowerCase();
  if (s.includes('uob') || s.includes('ยูโอบี')) return { code: 'UOB', accent: '#1D4ED8' };
  if (s.includes('ttb') || s.includes('ทหารไทย')) return { code: 'ttb', accent: '#2563EB' };
  if (s.includes('kbank') || s.includes('กสิกร')) return { code: 'KB', accent: '#15803D' };
  if (s.includes('scb') || s.includes('ไทยพาณิชย์')) return { code: 'SCB', accent: '#6D28D9' };
  if (s.includes('กรุงศรี') || s.includes('bay') || s.includes('first choice'))
    return { code: 'BAY', accent: '#CA8A04' };
  if (s.includes('ktc') || s.includes('บัตรกรุงไทย')) return { code: 'KTC', accent: '#BE123C' };
  if (s.includes('กรุงเทพ') || s.includes('bbl')) return { code: 'BBL', accent: '#1E3A8A' };
  if (s.includes('กรุงไทย') || s.includes('ktb')) return { code: 'KTB', accent: '#0284C7' };
  if (s.includes('ออมสิน') || s.includes('gsb')) return { code: 'GSB', accent: '#DB2777' };
  if (s.includes('lh')) return { code: 'LH', accent: '#0F766E' };
  if (s.includes('cimb')) return { code: 'CIMB', accent: '#B91C1C' };
  if (s.includes('aeon') || s.includes('อิออน')) return { code: 'AEON', accent: '#7E22CE' };
  if (s.includes('umay') || s.includes('ยูเมะ')) return { code: 'U+', accent: '#0369A1' };
  return { code: 'FIN', accent: '#475569' };
}

export function createInitialWorkspaceState(): WorkspaceState {
  return {
    monthlyBudget: 67000,
    strategy: 'avalanche',
    downSplitPct: 0,
    debts: [
      {
        id: 'debt_uob_cash',
        type: 'cash_card',
        institution: 'ยูโอบี (UOB)',
        name: 'Cash Plus',
        balance: 200000,
        apr: 25,
        minPayment: 6000,
        dueDay: 4,
        paidMonths: [],
      },
      {
        id: 'debt_ttb_card',
        type: 'credit_card',
        institution: 'ทหารไทยธนชาต (ttb)',
        name: 'ttb Credit',
        balance: 300000,
        apr: 16,
        minPayment: 24000,
        dueDay: 1,
        paidMonths: [],
      },
      {
        id: 'debt_uob_card',
        type: 'credit_card',
        institution: 'ยูโอบี (UOB)',
        name: 'UOB Credit',
        balance: 400000,
        apr: 16,
        minPayment: 32000,
        dueDay: 4,
        paidMonths: [],
      },
    ],
    snapshots: [
      { id: 'snap_2026_10', label: 'ต.ค. 69', total: 965000, monthOrder: 202610 },
      { id: 'snap_2026_11', label: 'พ.ย. 69', total: 932000, monthOrder: 202611 },
      { id: 'snap_2026_12', label: 'ธ.ค. 69', total: 900000, monthOrder: 202612 },
    ],
    payments: [],
    carConfig: {
      monthlyIncome: 66667,
      annualBonus: 45000,
      carType: 'new',
      carPrice: 1000000,
      downPct: 25,
      carRate: 1.98,
      carTerm: 60,
    },
    trueCostConfig: {
      insuranceAnnual: 22000,
      fuelMonthly: 4500,
      maintenanceMonthly: 1800,
      personalExpenses: 18000,
    },
  };
}

export function createZeroWorkspaceState(): WorkspaceState {
  const base = createInitialWorkspaceState();
  return {
    ...base,
    debts: [],
    snapshots: [],
    payments: [],
  };
}

export interface PortfolioMetrics {
  totalDebt: number;
  totalMinPayment: number;
  monthlyInterestBurn: number;
  dailyInterestBurn: number;
  weightedApr: number;
  bankMonthlyBurden: number;
  activeCount: number;
}

export function calcPortfolioMetrics(debts: DebtAccount[]): PortfolioMetrics {
  const activeDebts = debts.filter((d) => d.balance > 0);
  const totalDebt = activeDebts.reduce((sum, d) => sum + d.balance, 0);
  const totalMinPayment = activeDebts.reduce((sum, d) => sum + d.minPayment, 0);
  const monthlyInterestBurn = activeDebts.reduce(
    (sum, d) => sum + d.balance * (d.apr / 100 / 12),
    0
  );
  const weightedApr =
    totalDebt > 0
      ? activeDebts.reduce((sum, d) => sum + d.balance * d.apr, 0) / totalDebt
      : 0;
  const bankMonthlyBurden = calcBankDebtBurden(activeDebts);
  return {
    totalDebt,
    totalMinPayment,
    monthlyInterestBurn,
    dailyInterestBurn: monthlyInterestBurn / 30,
    weightedApr,
    bankMonthlyBurden,
    activeCount: activeDebts.length,
  };
}

export function calcBankDebtBurden(debts: DebtAccount[]): number {
  return debts.reduce((sum, d) => {
    if (d.balance <= 0) return sum;
    if (d.type === 'credit_card') return sum + d.balance * 0.1;
    if (d.type === 'cash_card') return sum + d.balance * 0.05;
    return sum + d.minPayment;
  }, 0);
}

export interface DebtPayoffMilestone {
  debtId: string;
  debtName: string;
  institution: string;
  apr: number;
  clearedMonth: number;
  clearedDateLabel: string;
}

export interface ScheduleMonthRow {
  month: number;
  dateLabel: string;
  remainingTotal: number;
  interestPaid: number;
  principalPaid: number;
  focusTargetName: string;
  extraApplied: number;
}

export interface PayoffSimulationResult {
  months: number;
  paidOff: boolean;
  totalInterest: number;
  series: number[];
  balAt24: number;
  milestones: DebtPayoffMilestone[];
  schedule: ScheduleMonthRow[];
  debtFreeDateLabel: string;
}

export function simulatePayoffDetailed(
  debts: DebtAccount[],
  debtBudget: number,
  strategy: PayoffStrategy = 'avalanche',
  lumpSum = 0,
  lumpMonth = 1,
  onlyMinimum = false
): PayoffSimulationResult {
  const working = debts
    .filter((d) => d.balance > 0)
    .map((d) => ({
      ...d,
      bal: Math.max(0, Number(d.balance) || 0),
      clearedMonth: 0,
    }));

  const initialTotal = working.reduce((sum, d) => sum + d.bal, 0);
  const series: number[] = [initialTotal];
  const milestones: DebtPayoffMilestone[] = [];
  const schedule: ScheduleMonthRow[] = [];

  if (initialTotal <= 0) {
    return {
      months: 0,
      paidOff: true,
      totalInterest: 0,
      series: [0],
      balAt24: 0,
      milestones: [],
      schedule: [],
      debtFreeDateLabel: monthOffsetToThaiDate(0),
    };
  }

  let totalInterest = 0;
  let month = 0;
  const maxMonths = 120;

  while (month < maxMonths && working.some((d) => d.bal > 1)) {
    month += 1;
    let monthInterest = 0;
    let monthTotalPaid = 0;

    for (const item of working) {
      if (item.bal > 0) {
        const interest = item.bal * (item.apr / 100 / 12);
        item.bal += interest;
        monthInterest += interest;
        totalInterest += interest;
      }
    }

    let spentOnMins = 0;
    for (const item of working) {
      if (item.bal > 0) {
        const pay = Math.min(item.bal, item.minPayment);
        item.bal -= pay;
        spentOnMins += pay;
        monthTotalPaid += pay;
        if (item.bal <= 1 && item.clearedMonth === 0) {
          item.bal = 0;
          item.clearedMonth = month;
          milestones.push({
            debtId: item.id,
            debtName: item.name,
            institution: item.institution,
            apr: item.apr,
            clearedMonth: month,
            clearedDateLabel: monthOffsetToThaiDate(month),
          });
        }
      }
    }

    let extraPool = onlyMinimum ? 0 : Math.max(0, debtBudget - spentOnMins);
    if (!onlyMinimum && lumpSum > 0 && month === lumpMonth) {
      extraPool += lumpSum;
    }

    let focusTargetName = 'จ่ายตามขั้นต่ำ';
    let extraApplied = 0;

    if (extraPool > 0) {
      const remaining = working.filter((d) => d.bal > 0);
      if (strategy === 'avalanche') {
        remaining.sort((a, b) => b.apr - a.apr || b.bal - a.bal);
      } else {
        remaining.sort((a, b) => a.bal - b.bal || b.apr - a.apr);
      }

      if (remaining.length > 0) {
        focusTargetName = `${remaining[0].name} (${remaining[0].apr}%)`;
      }

      for (const target of remaining) {
        if (extraPool <= 0) break;
        const pay = Math.min(target.bal, extraPool);
        target.bal -= pay;
        extraPool -= pay;
        extraApplied += pay;
        monthTotalPaid += pay;
        if (target.bal <= 1 && target.clearedMonth === 0) {
          target.bal = 0;
          target.clearedMonth = month;
          milestones.push({
            debtId: target.id,
            debtName: target.name,
            institution: target.institution,
            apr: target.apr,
            clearedMonth: month,
            clearedDateLabel: monthOffsetToThaiDate(month),
          });
        }
      }
    }

    const remainingTotal = Math.max(
      0,
      working.reduce((sum, d) => sum + d.bal, 0)
    );
    series.push(remainingTotal);

    if (month <= 24) {
      schedule.push({
        month,
        dateLabel: monthOffsetToThaiDate(month),
        remainingTotal,
        interestPaid: monthInterest,
        principalPaid: Math.max(0, monthTotalPaid - monthInterest),
        focusTargetName,
        extraApplied,
      });
    }
  }

  const paidOff = !working.some((d) => d.bal > 1);
  return {
    months: month,
    paidOff,
    totalInterest,
    series,
    balAt24: series[Math.min(24, series.length - 1)] ?? 0,
    milestones,
    schedule,
    debtFreeDateLabel: paidOff ? monthOffsetToThaiDate(month) : 'มากกว่า 10 ปี',
  };
}

export interface CarPaymentBreakdown {
  downAmt: number;
  loanAmt: number;
  totalInterest: number;
  monthly: number;
}

export function calcCarMonthly(cfg: CarConfig): CarPaymentBreakdown {
  const downAmt = cfg.carPrice * (cfg.downPct / 100);
  const loanAmt = Math.max(0, cfg.carPrice - downAmt);
  const years = cfg.carTerm / 12;
  const totalInterest = loanAmt * (cfg.carRate / 100) * years;
  let monthly = cfg.carTerm > 0 ? (loanAmt + totalInterest) / cfg.carTerm : 0;
  if (cfg.carType === 'used') {
    monthly *= 1.07;
  }
  return { downAmt, loanAmt, totalInterest, monthly };
}

export interface CarAffordabilityTier {
  downPct: number;
  maxCarPrice: number;
  downAmt: number;
  loanAmt: number;
  monthly: number;
}

export interface CarAffordabilityEstimate {
  effIncome: number;
  maxDsr: number;
  otherDebtMonthly: number;
  currentDebtDsr: number;
  maxTotalObligation: number;
  maxCarMonthly: number;
  safeCarMonthly: number;
  maxLoanAmt: number;
  safeLoanAmt: number;
  maxCarPrice: number;
  requiredDownForMaxCar: number;
  safeCarPrice: number;
  requiredDownForSafeCar: number;
  minDownForTargetCarAmt: number;
  minDownForTargetCarPct: number;
  excessBurdenMonthly: number;
  approxCardDebtToClear: number;
  canBorrowToday: boolean;
  tiers: CarAffordabilityTier[];
}

export function estimateCarAffordabilityFromDebt(
  cfg: CarConfig,
  otherDebtMonthly: number
): CarAffordabilityEstimate {
  const effIncome = Math.max(0, cfg.monthlyIncome + cfg.annualBonus / 12);
  const maxDsr = effIncome >= 70000 ? 60 : 50;
  const maxTotalObligation = effIncome * (maxDsr / 100);
  const currentDebtDsr = effIncome > 0 ? (otherDebtMonthly / effIncome) * 100 : 100;

  const maxCarMonthly = Math.max(0, maxTotalObligation - otherDebtMonthly);
  const safeDsrCap = Math.max(0, effIncome * 0.4 - otherDebtMonthly);
  const safeCarMonthly = Math.min(maxCarMonthly, safeDsrCap, effIncome * 0.35);

  const years = cfg.carTerm > 0 ? cfg.carTerm / 12 : 5;
  const flatFactor = 1 + (cfg.carRate / 100) * years;
  const vatFactor = cfg.carType === 'used' ? 1.07 : 1;
  const denom = Math.max(0.0001, vatFactor * flatFactor);

  const monthlyToLoan = (monthly: number) =>
    monthly > 0 && cfg.carTerm > 0 ? (monthly * cfg.carTerm) / denom : 0;

  const maxLoanAmt = monthlyToLoan(maxCarMonthly);
  const safeLoanAmt = monthlyToLoan(safeCarMonthly);

  const loanShare = Math.max(0.05, 1 - Math.min(95, Math.max(0, cfg.downPct)) / 100);
  const maxCarPrice = maxLoanAmt > 0 ? maxLoanAmt / loanShare : 0;
  const requiredDownForMaxCar = Math.max(0, maxCarPrice - maxLoanAmt);

  const safeCarPrice = safeLoanAmt > 0 ? safeLoanAmt / loanShare : 0;
  const requiredDownForSafeCar = Math.max(0, safeCarPrice - safeLoanAmt);

  const minDownForTargetCarAmt = Math.max(0, cfg.carPrice - maxLoanAmt);
  const minDownForTargetCarPct =
    cfg.carPrice > 0 ? Math.min(100, (minDownForTargetCarAmt / cfg.carPrice) * 100) : 0;

  const excessBurdenMonthly = Math.max(0, otherDebtMonthly - maxTotalObligation);
  // Thai banks count credit card debt at 10% of balance per month
  const approxCardDebtToClear = excessBurdenMonthly * 10;

  const tiers: CarAffordabilityTier[] = [15, 20, 25, 30].map((pct) => {
    const share = 1 - pct / 100;
    const price = maxLoanAmt > 0 ? maxLoanAmt / share : 0;
    return {
      downPct: pct,
      maxCarPrice: price,
      downAmt: Math.max(0, price - maxLoanAmt),
      loanAmt: maxLoanAmt,
      monthly: maxCarMonthly,
    };
  });

  return {
    effIncome,
    maxDsr,
    otherDebtMonthly,
    currentDebtDsr,
    maxTotalObligation,
    maxCarMonthly,
    safeCarMonthly,
    maxLoanAmt,
    safeLoanAmt,
    maxCarPrice,
    requiredDownForMaxCar,
    safeCarPrice,
    requiredDownForSafeCar,
    minDownForTargetCarAmt,
    minDownForTargetCarPct,
    excessBurdenMonthly,
    approxCardDebtToClear,
    canBorrowToday: maxLoanAmt >= 50000,
    tiers,
  };
}

export interface CardClosureAnalysis {
  debt: DebtAccount;
  monthlyInterestSaved: number;
  annualInterestSaved: number;
  dsrBurdenFreed: number;
  dsrPctFreed: number;
  extraCarLoanUnlocked: number;
  interestPer100k: number;
  dsrPer100k: number;
  balancedScore: number;
  ncbImpactLabel: string;
  ncbActionAdvice: string;
}

export function rankCardClosurePriority(
  debts: DebtAccount[],
  carConfig: CarConfig,
  goal: 'balanced' | 'interest' | 'dsr' = 'balanced'
): CardClosureAnalysis[] {
  const active = debts.filter((d) => d.balance > 0);
  if (active.length === 0) return [];

  const effIncome = Math.max(1, carConfig.monthlyIncome + carConfig.annualBonus / 12);
  const years = carConfig.carTerm > 0 ? carConfig.carTerm / 12 : 5;
  const flatFactor = 1 + (carConfig.carRate / 100) * years;
  const vatFactor = carConfig.carType === 'used' ? 1.07 : 1;
  const denom = Math.max(0.0001, vatFactor * flatFactor);

  const maxApr = Math.max(...active.map((d) => d.apr), 1);
  const maxBalance = Math.max(...active.map((d) => d.balance), 1);

  const items: CardClosureAnalysis[] = active.map((debt) => {
    const monthlyInterestSaved = debt.balance * (debt.apr / 100 / 12);
    const annualInterestSaved = monthlyInterestSaved * 12;

    const dsrBurdenFreed =
      debt.type === 'credit_card'
        ? debt.balance * 0.1
        : debt.type === 'cash_card'
          ? debt.balance * 0.05
          : debt.minPayment;

    const dsrPctFreed = (dsrBurdenFreed / effIncome) * 100;
    const extraCarLoanUnlocked =
      carConfig.carTerm > 0 ? (dsrBurdenFreed * carConfig.carTerm) / denom : 0;

    const interestPer100k = debt.apr * 1000;
    const dsrPer100k = debt.balance > 0 ? (dsrBurdenFreed / debt.balance) * 100000 : 0;

    // NCB credit bureau scoring boost: revolving cash cards & high-utilization cards hurt score most
    const ncbWeight =
      debt.type === 'cash_card' || debt.type === 'nano_loan'
        ? 1.0
        : debt.type === 'credit_card'
          ? 0.9
          : debt.type === 'bnpl'
            ? 0.75
            : 0.6;

    // Smaller balances are easier to close completely -> faster Status 11 / 0% utilization milestone
    const closureSpeedScore = 1 - Math.min(0.85, debt.balance / (maxBalance * 1.15));
    const aprNorm = debt.apr / maxApr;
    const dsrRateNorm = Math.min(1, dsrPer100k / 10000);

    const balancedScore = Math.round(
      (aprNorm * 0.4 + dsrRateNorm * 0.35 + ncbWeight * 0.15 + closureSpeedScore * 0.1) * 100
    );

    let ncbImpactLabel = 'ลดภาระรวมในรายงาน NCB';
    let ncbActionAdvice = 'ชำระปิดบัญชีเพื่อเปลี่ยนเป็นสถานะ 11 (ปิดบัญชีปกติ)';

    if (debt.type === 'cash_card' || debt.type === 'nano_loan') {
      ncbImpactLabel = 'ดีมากต่อบูโร — หยุดสินเชื่อหมุนเวียนดอกสูง';
      ncbActionAdvice =
        'ควรปิดจบและขอหนังสือยืนยันปิดบัญชี (สถานะ 11) เพราะแบงก์มองสินเชื่อกดเงินสดมีความเสี่ยงสูงกว่าบัตรเครดิต';
    } else if (debt.type === 'credit_card') {
      ncbImpactLabel = 'ลด DSR แรงสุด (10%) & ลดสัดส่วนใช้วงเงิน';
      ncbActionAdvice =
        'เคลียร์ยอดให้เหลือ 0%–20% ของวงเงินเพื่อลด DSR ทันที แต่แนะนำคงบัตรใบที่ถือมานานที่สุดไว้ (ไม่ต้องปิดบัตร) เพื่อรักษาอายุประวัติสถานะ 10';
    } else if (debt.type === 'personal_loan') {
      ncbImpactLabel = 'ลดจำนวนบัญชีค้าง & ปลดค่างวดรายเดือน';
      ncbActionAdvice = 'ปิดจบแล้วจะได้สถานะ 11 และปลดภาระค่างวดออกจาก DSR เต็มจำนวนในรอบรายงานถัดไป';
    } else if (debt.type === 'bnpl') {
      ncbImpactLabel = 'ลดบัญชีผ่อนยิบย่อย';
      ncbActionAdvice = 'ปิดยอดให้จบเร็วเพื่อลดจำนวนบัญชีที่เปิดใช้งานพร้อมกันในระบบเครดิต';
    }

    return {
      debt,
      monthlyInterestSaved,
      annualInterestSaved,
      dsrBurdenFreed,
      dsrPctFreed,
      extraCarLoanUnlocked,
      interestPer100k,
      dsrPer100k,
      balancedScore,
      ncbImpactLabel,
      ncbActionAdvice,
    };
  });

  if (goal === 'interest') {
    return items.sort(
      (a, b) => b.debt.apr - a.debt.apr || b.monthlyInterestSaved - a.monthlyInterestSaved
    );
  }
  if (goal === 'dsr') {
    return items.sort(
      (a, b) => b.dsrPer100k - a.dsrPer100k || a.debt.balance - b.debt.balance
    );
  }
  return items.sort((a, b) => b.balancedScore - a.balancedScore || b.debt.apr - a.debt.apr);
}

export interface CarReadinessResult {
  score: number;
  dsr: number;
  maxDsr: number;
  effIncome: number;
  status: 'ready' | 'borderline' | 'high_risk';
  verdictLabel: string;
  verdictDetail: string;
}

export function evaluateCarReadiness(
  monthlyIncome: number,
  annualBonus: number,
  otherDebtMonthly: number,
  carMonthly: number,
  downPct: number,
  remainingDebt: number
): CarReadinessResult {
  const effIncome = monthlyIncome + annualBonus / 12;
  const totalObligation = otherDebtMonthly + carMonthly;
  const dsr = effIncome > 0 ? (totalObligation / effIncome) * 100 : 100;
  const maxDsr = effIncome >= 70000 ? 60 : 50;

  let score = 100;
  if (dsr > maxDsr) {
    score -= Math.min(60, (dsr - maxDsr) * 2.2);
  } else if (dsr > 40) {
    score -= (dsr - 40) * 1.1;
  }
  if (carMonthly > effIncome * 0.35) score -= 12;
  if (downPct >= 25) score += 8;
  else if (downPct < 15) score -= 10;
  if (remainingDebt > effIncome * 6) score -= 10;

  const finalScore = Math.round(Math.max(5, Math.min(98, score)));
  if (finalScore >= 75 && dsr <= maxDsr) {
    return {
      score: finalScore,
      dsr,
      maxDsr,
      effIncome,
      status: 'ready',
      verdictLabel: 'โอกาสอนุมัติสูง',
      verdictDetail: 'สัดส่วนภาระหนี้ต่อรายได้อยู่ในเกณฑ์ธนาคารไทย พร้อมยื่นสินเชื่อรถได้มั่นใจ',
    };
  }
  if (finalScore >= 50) {
    return {
      score: finalScore,
      dsr,
      maxDsr,
      effIncome,
      status: 'borderline',
      verdictLabel: 'ก้ำกึ่ง / ควรลดหนี้เพิ่ม',
      verdictDetail: 'แนะนำเพิ่มเงินดาวน์หรือปิดบัตรดอกเบี้ยสูงบางใบก่อนยื่นไฟแนนซ์',
    };
  }
  return {
    score: finalScore,
    dsr,
    maxDsr,
    effIncome,
    status: 'high_risk',
    verdictLabel: 'เสี่ยงถูกปฏิเสธสูง',
    verdictDetail: 'ภาระ DSR เกินเพดานธนาคาร แนะนำโฟกัสปิดหนี้บัตรเครดิต/บัตรกดเงินสดก่อน',
  };
}

export function calcAmortizedMonthly(
  principal: number,
  annualRatePct: number,
  termMonths: number
): { monthly: number; totalInterest: number; totalPayable: number } {
  if (principal <= 0 || termMonths <= 0) {
    return { monthly: 0, totalInterest: 0, totalPayable: 0 };
  }
  const r = annualRatePct / 100 / 12;
  const monthly =
    r === 0
      ? principal / termMonths
      : (principal * r * Math.pow(1 + r, termMonths)) / (Math.pow(1 + r, termMonths) - 1);
  const totalPayable = monthly * termMonths;
  return {
    monthly,
    totalInterest: Math.max(0, totalPayable - principal),
    totalPayable,
  };
}

export interface RefinanceBankOffer {
  id: string;
  name: string;
  rate: number;
  term: number;
  maxLimit: number;
  highlight: string;
  note: string;
}

export function getRefinanceBanks2569(effIncome: number): RefinanceBankOffer[] {
  const lhRate = effIncome >= 100000 ? 12.99 : effIncome >= 75000 ? 18.99 : 19.99;
  return [
    {
      id: 'gsb',
      name: 'ธนาคารออมสิน (GSB)',
      rate: 8.99,
      term: 84,
      maxLimit: 500000,
      highlight: 'ดอกเบี้ยต่ำสุด',
      note: 'เกณฑ์คัดประวัติเข้มงวด วงเงินไม่เกิน 5 แสนบาท',
    },
    {
      id: 'ttb',
      name: 'ทีทีบี (ttb)',
      rate: 13.0,
      term: 72,
      maxLimit: 2000000,
      highlight: 'ผ่อนนานลดค่างวด',
      note: 'ผ่อนได้สูงสุด 72 งวด เหมาะลูกค้าบัญชีเงินเดือน/บัตรเดิม',
    },
    {
      id: 'cimb',
      name: 'CIMB Thai',
      rate: 14.99,
      term: 60,
      maxLimit: 2000000,
      highlight: 'วงเงินสูง',
      note: 'พิจารณาอนุมัติไว วงเงินสูงสุด 2 ล้านบาท',
    },
    {
      id: 'lh',
      name: 'LH Bank รวมหนี้',
      rate: lhRate,
      term: 60,
      maxLimit: 1500000,
      highlight: 'เรตตามฐานรายได้',
      note: `อัตราดอกเบี้ยตามรายได้ปัจจุบันของคุณอยู่ที่ ${lhRate.toFixed(2)}% ต่อปี`,
    },
    {
      id: 'krungsri',
      name: 'Krungsri iFIN',
      rate: 21.0,
      term: 60,
      maxLimit: 2000000,
      highlight: 'เหมาะปิดบัตร 25%',
      note: 'คุ้มค่าเฉพาะใช้ปิดบัตรกดเงินสดหรือสินเชื่อดอกเบี้ย 24%–25%',
    },
  ];
}

export function sanitizeId(raw: string, prefix: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, BLUEPRINT_LIMITS.ID_MAX_LEN);
  if (cleaned.length > 0 && BLUEPRINT_LIMITS.ID_PATTERN.test(cleaned)) {
    return cleaned;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function clampNum(val: unknown, min: number, max: number, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/**
 * Normalizes both new DEBT OS exports and legacy debtbyeve.vercel.app JSON backups.
 */
export function normalizeImportedState(raw: unknown): WorkspaceState {
  const fallback = createInitialWorkspaceState();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  const currentMonth = getCurrentMonthKey();

  const legacyPaidMap =
    obj.paidMap && typeof obj.paidMap === 'object'
      ? (obj.paidMap as Record<string, boolean>)
      : {};

  const debtsRaw = Array.isArray(obj.debts)
    ? obj.debts
    : Array.isArray(raw)
      ? raw
      : fallback.debts;

  const validTypes = Object.keys(DEBT_TYPE_META) as DebtType[];
  const debts: DebtAccount[] = debtsRaw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((d, idx) => {
      const id = sanitizeId(String(d.id ?? `debt_${Date.now()}_${idx}`), 'debt');
      const rawType = String(d.type ?? 'credit_card') as DebtType;
      const type: DebtType = validTypes.includes(rawType) ? rawType : 'other';
      const balance = clampNum(d.balance ?? d.amount, 0, BLUEPRINT_LIMITS.MAX_BALANCE, 0);
      const apr = clampNum(
        d.apr ?? d.rate ?? d.interest,
        0,
        BLUEPRINT_LIMITS.MAX_APR,
        DEBT_TYPE_META[type].defaultApr
      );
      const minPayment = clampNum(
        d.minPayment ?? d.minPay ?? Math.round(balance * DEBT_TYPE_META[type].minRatio),
        0,
        BLUEPRINT_LIMITS.MAX_BUDGET,
        0
      );
      const dueDay = Math.round(clampNum(d.dueDay ?? d.due, 1, 31, 1));
      const paidMonthsRaw = Array.isArray(d.paidMonths)
        ? d.paidMonths
            .filter((m): m is string => typeof m === 'string' && BLUEPRINT_LIMITS.MONTH_KEY_PATTERN.test(m))
            .slice(-BLUEPRINT_LIMITS.PAID_MONTHS_MAX)
        : [];
      const paidMonths =
        paidMonthsRaw.length > 0
          ? paidMonthsRaw
          : legacyPaidMap[String(d.id ?? '')]
            ? [currentMonth]
            : [];

      return {
        id,
        type,
        institution: String(d.institution ?? d.bank ?? 'อื่นๆ')
          .trim()
          .slice(0, BLUEPRINT_LIMITS.INSTITUTION_MAX_LEN) || 'อื่นๆ',
        name: String(d.name ?? d.title ?? 'บัญชีหนี้')
          .trim()
          .slice(0, BLUEPRINT_LIMITS.NAME_MAX_LEN) || 'บัญชีหนี้',
        balance,
        apr,
        minPayment,
        dueDay,
        paidMonths,
      };
    });

  const snapshotsRaw = Array.isArray(obj.snapshots) ? obj.snapshots : fallback.snapshots;
  const snapshots: MonthlySnapshot[] = snapshotsRaw
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .map((s, idx) => ({
      id: sanitizeId(String(s.id ?? `snap_${idx}_${Date.now()}`), 'snap'),
      label:
        String(s.label ?? `เดือน ${idx + 1}`)
          .trim()
          .slice(0, BLUEPRINT_LIMITS.SNAPSHOT_LABEL_MAX_LEN) || `เดือน ${idx + 1}`,
      total: clampNum(s.total, 0, BLUEPRINT_LIMITS.MAX_BALANCE, 0),
      monthOrder: clampNum(s.monthOrder, 0, 9999999999999, 202601 + idx),
    }))
    .sort((a, b) => a.monthOrder - b.monthOrder);

  const paymentsRaw = Array.isArray(obj.payments) ? obj.payments : [];
  const payments: PaymentLog[] = paymentsRaw
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
    .map((p, idx) => ({
      id: sanitizeId(String(p.id ?? `pay_${idx}_${Date.now()}`), 'pay'),
      debtId: sanitizeId(String(p.debtId ?? 'debt_unknown'), 'debt'),
      debtName: String(p.debtName ?? 'บัญชีหนี้').slice(0, BLUEPRINT_LIMITS.NAME_MAX_LEN),
      institution: String(p.institution ?? 'อื่นๆ').slice(0, BLUEPRINT_LIMITS.INSTITUTION_MAX_LEN),
      amount: clampNum(p.amount, 1, BLUEPRINT_LIMITS.MAX_BALANCE, 1),
      principalPaid: clampNum(p.principalPaid, 0, BLUEPRINT_LIMITS.MAX_BALANCE, 0),
      interestPaid: clampNum(p.interestPaid, 0, BLUEPRINT_LIMITS.MAX_BALANCE, 0),
      monthKey:
        typeof p.monthKey === 'string' && BLUEPRINT_LIMITS.MONTH_KEY_PATTERN.test(p.monthKey)
          ? p.monthKey
          : currentMonth,
      note: String(p.note ?? '').slice(0, BLUEPRINT_LIMITS.NOTE_MAX_LEN),
      createdAtIso: typeof p.createdAtIso === 'string' ? p.createdAtIso : new Date().toISOString(),
    }));

  const rawCar = (obj.carConfig && typeof obj.carConfig === 'object'
    ? obj.carConfig
    : {}) as Record<string, unknown>;
  const carConfig: CarConfig = {
    monthlyIncome: clampNum(rawCar.monthlyIncome, 0, 100_000_000, fallback.carConfig.monthlyIncome),
    annualBonus: clampNum(rawCar.annualBonus, 0, 100_000_000, fallback.carConfig.annualBonus),
    carType: rawCar.carType === 'used' ? 'used' : 'new',
    carPrice: clampNum(rawCar.carPrice, 0, 100_000_000, fallback.carConfig.carPrice),
    downPct: clampNum(rawCar.downPct, 0, 100, fallback.carConfig.downPct),
    carRate: clampNum(rawCar.carRate, 0, 30, fallback.carConfig.carRate),
    carTerm: clampNum(rawCar.carTerm, 12, 120, fallback.carConfig.carTerm),
  };

  const rawTrue = (obj.trueCostConfig && typeof obj.trueCostConfig === 'object'
    ? obj.trueCostConfig
    : {}) as Record<string, unknown>;
  const trueCostConfig: TrueCostConfig = {
    insuranceAnnual: clampNum(
      rawTrue.insuranceAnnual,
      0,
      5_000_000,
      fallback.trueCostConfig.insuranceAnnual
    ),
    fuelMonthly: clampNum(rawTrue.fuelMonthly, 0, 1_000_000, fallback.trueCostConfig.fuelMonthly),
    maintenanceMonthly: clampNum(
      rawTrue.maintenanceMonthly,
      0,
      1_000_000,
      fallback.trueCostConfig.maintenanceMonthly
    ),
    personalExpenses: clampNum(
      rawTrue.personalExpenses,
      0,
      10_000_000,
      fallback.trueCostConfig.personalExpenses
    ),
  };

  return {
    monthlyBudget: clampNum(
      obj.monthlyBudget,
      0,
      BLUEPRINT_LIMITS.MAX_BUDGET,
      fallback.monthlyBudget
    ),
    strategy: obj.strategy === 'snowball' ? 'snowball' : 'avalanche',
    downSplitPct: clampNum(obj.downSplitPct, 0, 100, 0),
    debts,
    snapshots,
    payments,
    carConfig,
    trueCostConfig,
  };
}
