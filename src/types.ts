export type DebtType =
  | 'credit_card'
  | 'cash_card'
  | 'personal_loan'
  | 'car_loan'
  | 'home_loan'
  | 'nano_loan'
  | 'bnpl'
  | 'other';

export type PayoffStrategy = 'avalanche' | 'snowball';

export type NavTab = 'overview' | 'plan' | 'refinance' | 'calendar' | 'bureau';

export interface DebtAccount {
  id: string;
  type: DebtType;
  institution: string;
  name: string;
  balance: number;
  apr: number;
  minPayment: number;
  dueDay: number;
  paidMonths: string[];
}

export interface MonthlySnapshot {
  id: string;
  label: string;
  total: number;
  monthOrder: number;
}

export interface PaymentLog {
  id: string;
  debtId: string;
  debtName: string;
  institution: string;
  amount: number;
  principalPaid: number;
  interestPaid: number;
  monthKey: string;
  note: string;
  createdAtIso: string;
}

export interface CarConfig {
  monthlyIncome: number;
  annualBonus: number;
  carType: 'new' | 'used';
  carPrice: number;
  downPct: number;
  carRate: number;
  carTerm: number;
}

export interface TrueCostConfig {
  insuranceAnnual: number;
  fuelMonthly: number;
  maintenanceMonthly: number;
  personalExpenses: number;
}

export interface WorkspaceState {
  monthlyBudget: number;
  strategy: PayoffStrategy;
  downSplitPct: number;
  debts: DebtAccount[];
  snapshots: MonthlySnapshot[];
  payments: PaymentLog[];
  carConfig: CarConfig;
  trueCostConfig: TrueCostConfig;
}

export const BLUEPRINT_LIMITS = {
  ID_MAX_LEN: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  NAME_MAX_LEN: 80,
  INSTITUTION_MAX_LEN: 80,
  SNAPSHOT_LABEL_MAX_LEN: 32,
  NOTE_MAX_LEN: 200,
  PAID_MONTHS_MAX: 24,
  MONTH_KEY_PATTERN: /^[0-9]{4}-[0-9]{2}$/,
  MAX_BALANCE: 1_000_000_000,
  MAX_APR: 100,
  MAX_BUDGET: 100_000_000,
} as const;

export const DEBT_TYPE_META: Record<
  DebtType,
  { label: string; defaultApr: number; minRatio: number; summary: string }
> = {
  credit_card: {
    label: 'บัตรเครดิต',
    defaultApr: 16,
    minRatio: 0.08,
    summary: 'ดอกเบี้ย 16% · ขั้นต่ำ 8%',
  },
  cash_card: {
    label: 'บัตรกดเงินสด',
    defaultApr: 25,
    minRatio: 0.03,
    summary: 'ดอกเบี้ย 25% · ขั้นต่ำ 3%',
  },
  personal_loan: {
    label: 'สินเชื่อส่วนบุคคล',
    defaultApr: 22,
    minRatio: 0.04,
    summary: 'ดอกเบี้ยเฉลี่ย 22%',
  },
  car_loan: {
    label: 'สินเชื่อรถยนต์',
    defaultApr: 4,
    minRatio: 0.02,
    summary: 'Flat Rate 2%–4%',
  },
  home_loan: {
    label: 'สินเชื่อที่อยู่อาศัย',
    defaultApr: 5.5,
    minRatio: 0.007,
    summary: 'ลดต้นลดดอก 5.5%',
  },
  nano_loan: {
    label: 'จำนำทะเบียน / นาโน',
    defaultApr: 24,
    minRatio: 0.05,
    summary: 'ดอกเบี้ย 24%',
  },
  bnpl: {
    label: 'ผ่อนสินค้า / BNPL',
    defaultApr: 15,
    minRatio: 0.1,
    summary: 'ผ่อนรายงวด 0%–15%',
  },
  other: {
    label: 'สินเชื่ออื่นๆ',
    defaultApr: 15,
    minRatio: 0.05,
    summary: 'กำหนดอัตราดอกเบี้ยเอง',
  },
};

export const BANK_DIRECTORY: string[] = [
  'ยูโอบี (UOB)',
  'ทหารไทยธนชาต (ttb)',
  'กสิกรไทย (KBANK)',
  'ไทยพาณิชย์ (SCB)',
  'กรุงศรี (BAY / First Choice)',
  'บัตรกรุงไทย (KTC)',
  'กรุงเทพ (BBL)',
  'กรุงไทย (KTB)',
  'ออมสิน (GSB)',
  'LH Bank',
  'CIMB Thai',
  'อิออน (AEON)',
  'ยูเมะพลัส (Umay+)',
  'อื่นๆ',
];
