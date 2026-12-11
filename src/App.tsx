import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  CalendarDays,
  Cloud,
  CloudOff,
  Database,
  Landmark,
  LayoutDashboard,
  LogIn,
  LogOut,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
  TrendingDown,
} from 'lucide-react';
import {
  CarConfig,
  DebtAccount,
  MonthlySnapshot,
  NavTab,
  PayoffStrategy,
  TrueCostConfig,
  WorkspaceState,
} from './types';
import { auth, signInWithGoogle, signOutAccount } from './lib/firebase';
import {
  calcPortfolioMetrics,
  createInitialWorkspaceState,
  createZeroWorkspaceState,
  fmtTHB,
  getThaiMonthLabelFromDate,
  normalizeImportedState,
  sanitizeId,
  simulatePayoffDetailed,
} from './lib/financeEngine';
import {
  cloudDeleteDebt,
  cloudDeletePayment,
  cloudDeleteSnapshot,
  cloudRecordPayment,
  cloudReplaceEntireWorkspace,
  cloudToggleDebtPaidMonth,
  cloudUpdateCarConfig,
  cloudUpdatePlanSettings,
  cloudUpdateTrueCostConfig,
  cloudUpsertDebt,
  cloudUpsertSnapshot,
  ensureCloudWorkspace,
  loadLocalWorkspace,
  saveLocalWorkspace,
  subscribeToCloudWorkspace,
} from './lib/workspaceStore';
import { OverviewTab } from './components/OverviewTab';
import { PlanCarTab, PlanSubTab } from './components/PlanCarTab';
import { RefinanceTab } from './components/RefinanceTab';
import { CalendarTab } from './components/CalendarTab';
import { BureauTab } from './components/BureauTab';
import { DebtModal } from './components/DebtModal';
import { PaymentModal } from './components/PaymentModal';
import { DataModal } from './components/DataModal';

const NAV_ITEMS: { id: NavTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'ภาพรวมหนี้สิน', shortLabel: 'ภาพรวม', icon: LayoutDashboard },
  { id: 'plan', label: 'แผนปลดหนี้ & ซื้อรถ', shortLabel: 'แผน & รถ', icon: TrendingDown },
  { id: 'refinance', label: 'สินเชื่อรวมหนี้ 2569', shortLabel: 'รวมหนี้', icon: Landmark },
  { id: 'calendar', label: 'ปฏิทิน & จ่ายจริง', shortLabel: 'ปฏิทิน', icon: CalendarDays },
  { id: 'bureau', label: 'เครดิตบูโร & สคริปต์', shortLabel: 'บูโร', icon: ShieldCheck },
];

const THEME_STORAGE_KEY = 'debt_os_theme_v2';

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState>(() => loadLocalWorkspace());
  const workspaceRef = useRef<WorkspaceState>(workspace);
  workspaceRef.current = workspace;

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [planSubTab, setPlanSubTab] = useState<PlanSubTab>('car');
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);

  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<DebtAccount | null>(null);
  const [paymentDebt, setPaymentDebt] = useState<DebtAccount | null>(null);
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const [pendingDeleteDebt, setPendingDeleteDebt] = useState<DebtAccount | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const planDebounceRef = useRef<number | null>(null);
  const carDebounceRef = useRef<number | null>(null);
  const trueCostDebounceRef = useRef<number | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Sync Tailwind v4 dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage error
    }
  }, [isDark]);

  // Persist locally whenever in guest mode or as local cache
  useEffect(() => {
    saveLocalWorkspace(workspace);
  }, [workspace]);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Attach Firestore listeners only when auth is ready and user is verified
  const uid = user?.emailVerified ? user.uid : null;

  useEffect(() => {
    if (!authReady || !uid) {
      setCloudLoading(false);
      return;
    }

    let cancelled = false;
    let unsubCloud: (() => void) | null = null;
    setCloudLoading(true);
    setCloudError(null);

    const startSync = async () => {
      try {
        const seeded = await ensureCloudWorkspace(uid, workspaceRef.current);
        if (cancelled) return;
        if (seeded) {
          notify('ซิงค์ข้อมูลปัจจุบันขึ้นคลาวด์ Firebase เรียบร้อยแล้ว');
        }
        unsubCloud = subscribeToCloudWorkspace(uid, {
          onSettings: (settings) => {
            setWorkspace((prev) => ({
              ...prev,
              monthlyBudget: settings.monthlyBudget,
              strategy: settings.strategy,
              downSplitPct: settings.downSplitPct,
              carConfig: settings.carConfig,
              trueCostConfig: settings.trueCostConfig,
            }));
          },
          onDebts: (debts) => {
            setWorkspace((prev) => ({ ...prev, debts }));
            setCloudLoading(false);
          },
          onSnapshots: (snapshots) => {
            setWorkspace((prev) => ({ ...prev, snapshots }));
          },
          onPayments: (payments) => {
            setWorkspace((prev) => ({ ...prev, payments }));
          },
          onError: (err) => {
            setCloudError(err.message);
            setCloudLoading(false);
          },
        });
      } catch (err) {
        if (!cancelled) {
          setCloudError(err instanceof Error ? err.message : String(err));
          setCloudLoading(false);
        }
      }
    };

    void startSync();

    return () => {
      cancelled = true;
      if (unsubCloud) unsubCloud();
    };
  }, [authReady, uid, notify]);

  // Derived sidebar telemetry
  const metrics = useMemo(() => calcPortfolioMetrics(workspace.debts), [workspace.debts]);
  const quickSim = useMemo(() => {
    const surplus = Math.max(0, workspace.monthlyBudget - metrics.totalMinPayment);
    const downSaving = Math.round(surplus * (workspace.downSplitPct / 100));
    const debtBudget = Math.max(metrics.totalMinPayment, workspace.monthlyBudget - downSaving);
    return simulatePayoffDetailed(workspace.debts, debtBudget, workspace.strategy);
  }, [workspace.debts, workspace.monthlyBudget, workspace.downSplitPct, workspace.strategy, metrics.totalMinPayment]);

  const progressPct = useMemo(() => {
    const peak = Math.max(
      metrics.totalDebt,
      ...workspace.snapshots.map((s) => s.total),
      1
    );
    if (metrics.totalDebt <= 0) return 100;
    const paidRatio = ((peak - metrics.totalDebt) / peak) * 100;
    return Math.max(0, Math.min(100, Math.round(paidRatio)));
  }, [metrics.totalDebt, workspace.snapshots]);

  // Handlers
  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      notify('เข้าสู่ระบบสำเร็จ กำลังซิงค์ข้อมูลคลาวด์');
    } catch {
      notify('ยกเลิกการเข้าสู่ระบบหรือป๊อปอัปถูกบล็อก');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutAccount();
      notify('ออกจากระบบแล้ว เปลี่ยนกลับเป็นโหมดเก็บข้อมูลในเครื่อง');
    } catch {
      notify('ไม่สามารถออกจากระบบได้ กรุณาลองใหม่');
    }
  };

  const handleSaveDebt = async (debt: DebtAccount, isExisting: boolean) => {
    setWorkspace((prev) => ({
      ...prev,
      debts: isExisting
        ? prev.debts.map((d) => (d.id === debt.id ? debt : d))
        : [...prev.debts, debt],
    }));
    if (uid) {
      await cloudUpsertDebt(uid, debt, isExisting);
    }
    notify(isExisting ? `อัปเดตบัญชี ${debt.name} แล้ว` : `เพิ่มบัญชี ${debt.name} แล้ว`);
  };

  const handleConfirmDeleteDebt = async () => {
    if (!pendingDeleteDebt) return;
    const target = pendingDeleteDebt;
    setPendingDeleteDebt(null);
    setWorkspace((prev) => ({
      ...prev,
      debts: prev.debts.filter((d) => d.id !== target.id),
    }));
    if (uid) {
      await cloudDeleteDebt(uid, target.id);
    }
    notify(`ลบบัญชี ${target.name} เรียบร้อยแล้ว`);
  };

  const handleRecordPayment = async (payload: {
    debt: DebtAccount;
    amount: number;
    principalPaid: number;
    interestPaid: number;
    monthKey: string;
    note: string;
  }) => {
    const { debt, amount, principalPaid, interestPaid, monthKey, note } = payload;
    const nextBalance = Math.max(0, Math.round(debt.balance - principalPaid));
    const nextPaidMonths = debt.paidMonths.includes(monthKey)
      ? debt.paidMonths
      : [...debt.paidMonths, monthKey].slice(-24);

    const logId = sanitizeId(`pay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, 'pay');
    const newLog = {
      id: logId,
      debtId: debt.id,
      debtName: debt.name,
      institution: debt.institution,
      amount,
      principalPaid,
      interestPaid,
      monthKey,
      note,
      createdAtIso: new Date().toISOString(),
    };

    setWorkspace((prev) => ({
      ...prev,
      debts: prev.debts.map((d) =>
        d.id === debt.id ? { ...d, balance: nextBalance, paidMonths: nextPaidMonths } : d
      ),
      payments: [newLog, ...prev.payments],
    }));

    if (uid) {
      await cloudRecordPayment(uid, debt, nextBalance, nextPaidMonths, {
        id: newLog.id,
        debtId: newLog.debtId,
        debtName: newLog.debtName,
        institution: newLog.institution,
        amount: newLog.amount,
        principalPaid: newLog.principalPaid,
        interestPaid: newLog.interestPaid,
        monthKey: newLog.monthKey,
        note: newLog.note,
      });
    }
    notify(`บันทึกยอดจ่าย ${fmtTHB(amount)} ให้ ${debt.name} แล้ว`);
  };

  const handleTogglePaidMonth = async (debt: DebtAccount, monthKey: string) => {
    const alreadyPaid = debt.paidMonths.includes(monthKey);
    const nextPaidMonths = alreadyPaid
      ? debt.paidMonths.filter((m) => m !== monthKey)
      : [...debt.paidMonths, monthKey].slice(-24);

    setWorkspace((prev) => ({
      ...prev,
      debts: prev.debts.map((d) =>
        d.id === debt.id ? { ...d, paidMonths: nextPaidMonths } : d
      ),
    }));

    if (uid) {
      await cloudToggleDebtPaidMonth(uid, debt.id, nextPaidMonths);
    }
  };

  const handleResetPaidMonth = async (monthKey: string) => {
    const affected = workspace.debts.filter((d) => d.paidMonths.includes(monthKey));
    if (affected.length === 0) {
      notify('เช็กลิสต์รอบเดือนนี้ยังไม่ได้ติ๊กจ่ายรายการใด');
      return;
    }

    setWorkspace((prev) => ({
      ...prev,
      debts: prev.debts.map((d) => ({
        ...d,
        paidMonths: d.paidMonths.filter((m) => m !== monthKey),
      })),
    }));

    if (uid) {
      await Promise.all(
        affected.map((d) =>
          cloudToggleDebtPaidMonth(
            uid,
            d.id,
            d.paidMonths.filter((m) => m !== monthKey)
          )
        )
      );
    }
    notify('รีเซ็ตเช็กลิสต์รอบเดือนนี้เรียบร้อยแล้ว');
  };

  const handleSaveSnapshot = async () => {
    const now = new Date();
    const label = getThaiMonthLabelFromDate(now);
    const monthOrder = now.getFullYear() * 100 + (now.getMonth() + 1);
    const existing = workspace.snapshots.find((s) => s.label === label);
    const nextSnap: MonthlySnapshot = {
      id: existing ? existing.id : sanitizeId(`snap_${monthOrder}`, 'snap'),
      label,
      total: Math.round(metrics.totalDebt),
      monthOrder,
    };

    setWorkspace((prev) => {
      const nextList = existing
        ? prev.snapshots.map((s) => (s.id === existing.id ? nextSnap : s))
        : [...prev.snapshots, nextSnap].sort((a, b) => a.monthOrder - b.monthOrder);
      return { ...prev, snapshots: nextList };
    });

    if (uid) {
      await cloudUpsertSnapshot(uid, nextSnap, Boolean(existing));
    }
    notify(`บันทึกยอดหนี้เดือน ${label} (${fmtTHB(metrics.totalDebt)}) แล้ว`);
  };

  const handleDeleteSnapshot = async (snapId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      snapshots: prev.snapshots.filter((s) => s.id !== snapId),
    }));
    if (uid) {
      await cloudDeleteSnapshot(uid, snapId);
    }
    notify('ลบประวัติรายเดือนรายการดังกล่าวแล้ว');
  };

  const handleDeletePayment = async (paymentId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      payments: prev.payments.filter((p) => p.id !== paymentId),
    }));
    if (uid) {
      await cloudDeletePayment(uid, paymentId);
    }
    notify('ลบบันทึกการชำระเงินแล้ว');
  };

  const handleUpdatePlan = (next: {
    monthlyBudget: number;
    strategy: PayoffStrategy;
    downSplitPct: number;
  }) => {
    setWorkspace((prev) => ({
      ...prev,
      monthlyBudget: next.monthlyBudget,
      strategy: next.strategy,
      downSplitPct: next.downSplitPct,
    }));
    if (uid) {
      if (planDebounceRef.current) window.clearTimeout(planDebounceRef.current);
      planDebounceRef.current = window.setTimeout(() => {
        void cloudUpdatePlanSettings(uid, next);
      }, 800);
    }
  };

  const handleUpdateCarConfig = (next: CarConfig) => {
    setWorkspace((prev) => ({ ...prev, carConfig: next }));
    if (uid) {
      if (carDebounceRef.current) window.clearTimeout(carDebounceRef.current);
      carDebounceRef.current = window.setTimeout(() => {
        void cloudUpdateCarConfig(uid, next);
      }, 800);
    }
  };

  const handleUpdateTrueCostConfig = (next: TrueCostConfig) => {
    setWorkspace((prev) => ({ ...prev, trueCostConfig: next }));
    if (uid) {
      if (trueCostDebounceRef.current) window.clearTimeout(trueCostDebounceRef.current);
      trueCostDebounceRef.current = window.setTimeout(() => {
        void cloudUpdateTrueCostConfig(uid, next);
      }, 800);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `debt-os-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('ส่งออกไฟล์สำรองข้อมูล JSON เรียบร้อยแล้ว');
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const normalized = normalizeImportedState(parsed);
      setWorkspace(normalized);
      if (uid) {
        await cloudReplaceEntireWorkspace(uid, normalized);
      }
      notify(`นำเข้าข้อมูลสำเร็จ (${normalized.debts.length} บัญชีหนี้)`);
    } catch {
      notify('ไฟล์ JSON ไม่ถูกต้อง กรุณาตรวจสอบไฟล์สำรองอีกครั้ง');
    }
  };

  const handleClearToZero = async () => {
    const zero = createZeroWorkspaceState();
    setWorkspace(zero);
    if (uid) {
      await cloudReplaceEntireWorkspace(uid, zero);
    }
    notify('ล้างรายการหนี้เป็น 0 ทั้งหมดเรียบร้อยแล้ว');
  };

  const handleResetSample = async () => {
    const sample = createInitialWorkspaceState();
    setWorkspace(sample);
    if (uid) {
      await cloudReplaceEntireWorkspace(uid, sample);
    }
    notify('รีเซ็ตกลับข้อมูลตัวอย่างเริ่มต้นเรียบร้อยแล้ว');
  };

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];
  const ringCircumference = 2 * Math.PI * 22;
  const ringOffset = ringCircumference * (1 - progressPct / 100);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Obsidian Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-slate-950 text-slate-100 border-r border-slate-800/80">
        {/* Brand */}
        <div className="px-5 h-16 flex items-center justify-between border-b border-slate-800/80">
          <span className="font-bold tracking-tight text-lg text-white whitespace-nowrap shrink-0">
            DEBT OS
          </span>
          <button
            type="button"
            onClick={() => setIsDark((d) => !d)}
            aria-label={isDark ? 'สลับเป็นโหมดสว่าง' : 'สลับเป็นโหมดมืด'}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        {/* Live Progress Widget */}
        <div className="p-5 border-b border-slate-800/80">
          <div className="flex items-center gap-3.5">
            <svg width="54" height="54" viewBox="0 0 54 54" className="shrink-0 -rotate-90">
              <circle
                cx="27"
                cy="27"
                r="22"
                fill="none"
                stroke="#1E293B"
                strokeWidth="4.5"
              />
              <circle
                cx="27"
                cy="27"
                r="22"
                fill="none"
                stroke="#14B8A6"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <div className="min-w-0">
              <div className="text-[11px] text-slate-400">ยอดหนี้คงเหลือ</div>
              <div className="text-lg font-bold text-white num-tabular truncate">
                {fmtTHB(metrics.totalDebt)}
              </div>
              <div className="text-[11px] text-teal-400 num-tabular">
                ลดแล้ว {progressPct}% · หมด {quickSim.debtFreeDateLabel}
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="เมนูหลัก">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-teal-500/15 text-teal-300'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Account & Data Utilities */}
        <div className="p-4 border-t border-slate-800/80 space-y-2.5">
          {uid && user ? (
            <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Cloud className="w-4 h-4 text-teal-400 shrink-0" />
                  <span className="text-xs font-medium text-white truncate">
                    {user.displayName || 'บัญชี Google'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  aria-label="ออกจากระบบ"
                  className="p-1 text-slate-400 hover:text-white transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="text-[11px] text-slate-400">
                {cloudLoading ? 'กำลังซิงค์ข้อมูล...' : 'ซิงค์คลาวด์ Firebase อัตโนมัติ'}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold rounded-lg bg-white text-slate-950 hover:bg-slate-200 transition-colors whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              ซิงค์คลาวด์ด้วย Google
            </button>
          )}

          <button
            type="button"
            onClick={() => setDataModalOpen(true)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-800 text-slate-300 hover:text-white hover:bg-slate-900 transition-colors whitespace-nowrap"
          >
            <Database className="w-3.5 h-3.5 shrink-0" />
            สำรอง / นำเข้า JSON
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb/Title — Clean spacing — 1 Primary Action */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 px-4 lg:px-8 bg-white/90 dark:bg-[#0B0F19]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-bold tracking-tight text-base text-slate-900 dark:text-white whitespace-nowrap shrink-0">
              DEBT OS
            </span>
            <span className="hidden lg:inline text-xs text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
              DEBT OS /
            </span>
            <h1 className="text-sm lg:text-base font-semibold text-slate-900 dark:text-white truncate">
              {activeNavMeta.label}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Mobile-only quick icons (keeps header <= 14% height total with bottom nav) */}
            <button
              type="button"
              onClick={() => setDataModalOpen(true)}
              aria-label="จัดการและสำรองข้อมูล"
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Database className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              aria-label="สลับโหมดสี"
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {!uid ? (
              <button
                type="button"
                onClick={handleSignIn}
                aria-label="ซิงค์คลาวด์ด้วย Google"
                className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <CloudOff className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignOut}
                aria-label="ออกจากระบบคลาวด์"
                className="lg:hidden p-2 rounded-lg text-teal-600 dark:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Cloud className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setEditingDebt(null);
                setDebtModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              เพิ่มบัญชีหนี้
            </button>
          </div>
        </header>

        {/* Cloud Error Banner (if any) */}
        {cloudError && (
          <div className="mx-4 lg:mx-8 mt-4 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
            <span>ไม่สามารถเชื่อมต่อข้อมูลคลาวด์ได้ชั่วคราว ({cloudError})</span>
            <button
              type="button"
              onClick={() => setCloudError(null)}
              className="underline font-medium shrink-0"
            >
              ปิดข้อความ
            </button>
          </div>
        )}

        {/* Viewport Workspace */}
        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 lg:px-8 py-6 pb-24 lg:pb-12">
          {activeTab === 'overview' && (
            <OverviewTab
              debts={workspace.debts}
              snapshots={workspace.snapshots}
              monthlyBudget={workspace.monthlyBudget}
              carConfig={workspace.carConfig}
              isDark={isDark}
              onAddDebt={() => {
                setEditingDebt(null);
                setDebtModalOpen(true);
              }}
              onEditDebt={(debt) => {
                setEditingDebt(debt);
                setDebtModalOpen(true);
              }}
              onDeleteDebt={(debt) => setPendingDeleteDebt(debt)}
              onOpenPayment={(debt) => setPaymentDebt(debt)}
              onSaveSnapshot={() => void handleSaveSnapshot()}
              onDeleteSnapshot={(id) => void handleDeleteSnapshot(id)}
              onOpenCarPlan={(subTab = 'car') => {
                setPlanSubTab(subTab);
                setActiveTab('plan');
              }}
            />
          )}

          {activeTab === 'plan' && (
            <PlanCarTab
              debts={workspace.debts}
              monthlyBudget={workspace.monthlyBudget}
              strategy={workspace.strategy}
              downSplitPct={workspace.downSplitPct}
              carConfig={workspace.carConfig}
              trueCostConfig={workspace.trueCostConfig}
              isDark={isDark}
              initialSubTab={planSubTab}
              onUpdatePlan={handleUpdatePlan}
              onUpdateCarConfig={handleUpdateCarConfig}
              onUpdateTrueCostConfig={handleUpdateTrueCostConfig}
            />
          )}

          {activeTab === 'refinance' && (
            <RefinanceTab
              debts={workspace.debts}
              carConfig={workspace.carConfig}
              onNotify={notify}
            />
          )}

          {activeTab === 'calendar' && (
            <CalendarTab
              debts={workspace.debts}
              payments={workspace.payments}
              onTogglePaidMonth={(debt, mk) => void handleTogglePaidMonth(debt, mk)}
              onResetPaidMonth={(mk) => void handleResetPaidMonth(mk)}
              onOpenPayment={(debt) => setPaymentDebt(debt)}
              onDeletePayment={(id) => void handleDeletePayment(id)}
            />
          )}

          {activeTab === 'bureau' && <BureauTab debts={workspace.debts} onNotify={notify} />}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="แถบนำทางมือถือ"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active
                  ? 'text-teal-600 dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-full px-1">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <DebtModal
        open={debtModalOpen}
        editingDebt={editingDebt}
        onClose={() => setDebtModalOpen(false)}
        onSave={(debt, isExisting) => void handleSaveDebt(debt, isExisting)}
      />

      <PaymentModal
        debt={paymentDebt}
        onClose={() => setPaymentDebt(null)}
        onConfirm={(payload) => void handleRecordPayment(payload)}
      />

      <DataModal
        open={dataModalOpen}
        isCloudSignedIn={Boolean(uid)}
        onClose={() => setDataModalOpen(false)}
        onExportJson={handleExportJson}
        onImportJson={(file) => void handleImportJson(file)}
        onClearToZero={() => void handleClearToZero()}
        onResetSample={() => void handleResetSample()}
      />

      {/* Delete Confirmation Dialog (replaces window.confirm) */}
      {pendingDeleteDebt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-debt-title"
        >
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-xl">
            <div className="space-y-1">
              <h2 id="delete-debt-title" className="text-base font-semibold text-slate-900 dark:text-white">
                ยืนยันการลบบัญชีหนี้
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                ต้องการลบบัญชี <strong className="text-slate-900 dark:text-white">{pendingDeleteDebt.name}</strong> ({fmtTHB(pendingDeleteDebt.balance)}) ออกจากรายการหรือไม่
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteDebt(null)}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteDebt()}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 text-white"
              >
                ลบบัญชี
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 lg:bottom-6 right-4 lg:right-6 z-50 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium shadow-lg max-w-sm"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
