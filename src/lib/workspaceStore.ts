import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BLUEPRINT_LIMITS,
  CarConfig,
  DebtAccount,
  MonthlySnapshot,
  PaymentLog,
  PayoffStrategy,
  TrueCostConfig,
  WorkspaceState,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  clampNum,
  createInitialWorkspaceState,
  normalizeImportedState,
  sanitizeId,
} from './financeEngine';

const LOCAL_STORAGE_KEY = 'debt_os_pro_v2';
const LEGACY_LOCAL_KEY = 'debt_os_vercel_v1';

export function loadLocalWorkspace(): WorkspaceState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY) || localStorage.getItem(LEGACY_LOCAL_KEY);
    if (raw) {
      return normalizeImportedState(JSON.parse(raw));
    }
  } catch {
    // Fallback to initial sample workspace
  }
  return createInitialWorkspaceState();
}

export function saveLocalWorkspace(state: WorkspaceState): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in restricted browsers
  }
}

function sanitizeCarConfig(cfg: CarConfig): CarConfig {
  return {
    monthlyIncome: clampNum(cfg.monthlyIncome, 0, 100_000_000, 0),
    annualBonus: clampNum(cfg.annualBonus, 0, 100_000_000, 0),
    carType: cfg.carType === 'used' ? 'used' : 'new',
    carPrice: clampNum(cfg.carPrice, 0, 100_000_000, 0),
    downPct: clampNum(cfg.downPct, 0, 100, 25),
    carRate: clampNum(cfg.carRate, 0, 30, 1.98),
    carTerm: clampNum(cfg.carTerm, 12, 120, 60),
  };
}

function sanitizeTrueCostConfig(cfg: TrueCostConfig): TrueCostConfig {
  return {
    insuranceAnnual: clampNum(cfg.insuranceAnnual, 0, 5_000_000, 0),
    fuelMonthly: clampNum(cfg.fuelMonthly, 0, 1_000_000, 0),
    maintenanceMonthly: clampNum(cfg.maintenanceMonthly, 0, 1_000_000, 0),
    personalExpenses: clampNum(cfg.personalExpenses, 0, 10_000_000, 0),
  };
}

function sanitizeDebtPayload(debt: DebtAccount) {
  return {
    type: debt.type,
    institution: debt.institution.trim().slice(0, BLUEPRINT_LIMITS.INSTITUTION_MAX_LEN) || 'อื่นๆ',
    name: debt.name.trim().slice(0, BLUEPRINT_LIMITS.NAME_MAX_LEN) || 'บัญชีหนี้',
    balance: clampNum(debt.balance, 0, BLUEPRINT_LIMITS.MAX_BALANCE, 0),
    apr: clampNum(debt.apr, 0, BLUEPRINT_LIMITS.MAX_APR, 0),
    minPayment: clampNum(debt.minPayment, 0, BLUEPRINT_LIMITS.MAX_BUDGET, 0),
    dueDay: Math.round(clampNum(debt.dueDay, 1, 31, 1)),
    paidMonths: debt.paidMonths
      .filter((m) => BLUEPRINT_LIMITS.MONTH_KEY_PATTERN.test(m))
      .slice(-BLUEPRINT_LIMITS.PAID_MONTHS_MAX),
  };
}

export async function ensureCloudWorkspace(
  uid: string,
  localFallback: WorkspaceState
): Promise<boolean> {
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return false;
    }

    // Create parent workspace document first to satisfy Master Gate invariant
    await setDoc(userRef, {
      ownerId: uid,
      monthlyBudget: clampNum(localFallback.monthlyBudget, 0, BLUEPRINT_LIMITS.MAX_BUDGET, 67000),
      strategy: localFallback.strategy === 'snowball' ? 'snowball' : 'avalanche',
      downSplitPct: clampNum(localFallback.downSplitPct, 0, 100, 0),
      carConfig: sanitizeCarConfig(localFallback.carConfig),
      trueCostConfig: sanitizeTrueCostConfig(localFallback.trueCostConfig),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Seed initial local data (bounded to <= 25 items) so user doesn't start blank
    const batch = writeBatch(db);
    for (const debt of localFallback.debts.slice(0, 20)) {
      const debtId = sanitizeId(debt.id, 'debt');
      const dRef = doc(db, 'users', uid, 'debts', debtId);
      batch.set(dRef, {
        ownerId: uid,
        ...sanitizeDebtPayload(debt),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const snapItem of localFallback.snapshots.slice(0, 12)) {
      const snapId = sanitizeId(snapItem.id, 'snap');
      const sRef = doc(db, 'users', uid, 'snapshots', snapId);
      batch.set(sRef, {
        ownerId: uid,
        label: snapItem.label.trim().slice(0, BLUEPRINT_LIMITS.SNAPSHOT_LABEL_MAX_LEN) || 'ล่าสุด',
        total: clampNum(snapItem.total, 0, BLUEPRINT_LIMITS.MAX_BALANCE, 0),
        monthOrder: clampNum(snapItem.monthOrder, 0, 9999999999999, Date.now()),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export function subscribeToCloudWorkspace(
  uid: string,
  callbacks: {
    onSettings: (settings: {
      monthlyBudget: number;
      strategy: PayoffStrategy;
      downSplitPct: number;
      carConfig: CarConfig;
      trueCostConfig: TrueCostConfig;
    }) => void;
    onDebts: (debts: DebtAccount[]) => void;
    onSnapshots: (snapshots: MonthlySnapshot[]) => void;
    onPayments: (payments: PaymentLog[]) => void;
    onError: (err: Error) => void;
  }
): () => void {
  const unsubscribers: (() => void)[] = [];

  const userPath = `users/${uid}`;
  unsubscribers.push(
    onSnapshot(
      doc(db, 'users', uid),
      (snapshot) => {
        if (!snapshot.exists()) return;
        const data = snapshot.data();
        callbacks.onSettings({
          monthlyBudget: Number(data.monthlyBudget) || 0,
          strategy: data.strategy === 'snowball' ? 'snowball' : 'avalanche',
          downSplitPct: Number(data.downSplitPct) || 0,
          carConfig: sanitizeCarConfig(data.carConfig as CarConfig),
          trueCostConfig: sanitizeTrueCostConfig(data.trueCostConfig as TrueCostConfig),
        });
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, userPath);
        } catch (wrapped) {
          callbacks.onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    )
  );

  const debtsPath = `users/${uid}/debts`;
  const debtsQuery = query(
    collection(db, 'users', uid, 'debts'),
    where('ownerId', '==', uid),
    limit(100)
  );
  unsubscribers.push(
    onSnapshot(
      debtsQuery,
      (snap) => {
        const list: DebtAccount[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            type: data.type,
            institution: String(data.institution || 'อื่นๆ'),
            name: String(data.name || 'บัญชีหนี้'),
            balance: Number(data.balance) || 0,
            apr: Number(data.apr) || 0,
            minPayment: Number(data.minPayment) || 0,
            dueDay: Number(data.dueDay) || 1,
            paidMonths: Array.isArray(data.paidMonths) ? data.paidMonths.map(String) : [],
          };
        });
        callbacks.onDebts(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, debtsPath);
        } catch (wrapped) {
          callbacks.onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    )
  );

  const snapsPath = `users/${uid}/snapshots`;
  const snapsQuery = query(
    collection(db, 'users', uid, 'snapshots'),
    where('ownerId', '==', uid),
    limit(60)
  );
  unsubscribers.push(
    onSnapshot(
      snapsQuery,
      (snap) => {
        const list: MonthlySnapshot[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              label: String(data.label || ''),
              total: Number(data.total) || 0,
              monthOrder: Number(data.monthOrder) || 0,
            };
          })
          .sort((a, b) => a.monthOrder - b.monthOrder);
        callbacks.onSnapshots(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, snapsPath);
        } catch (wrapped) {
          callbacks.onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    )
  );

  const paymentsPath = `users/${uid}/payments`;
  const paymentsQuery = query(
    collection(db, 'users', uid, 'payments'),
    where('ownerId', '==', uid),
    limit(100)
  );
  unsubscribers.push(
    onSnapshot(
      paymentsQuery,
      (snap) => {
        const list: PaymentLog[] = snap.docs
          .map((d) => {
            const data = d.data();
            const ts = data.createdAt as Timestamp | undefined;
            return {
              id: d.id,
              debtId: String(data.debtId || ''),
              debtName: String(data.debtName || ''),
              institution: String(data.institution || ''),
              amount: Number(data.amount) || 0,
              principalPaid: Number(data.principalPaid) || 0,
              interestPaid: Number(data.interestPaid) || 0,
              monthKey: String(data.monthKey || ''),
              note: String(data.note || ''),
              createdAtIso: ts ? ts.toDate().toISOString() : new Date().toISOString(),
            };
          })
          .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
        callbacks.onPayments(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, paymentsPath);
        } catch (wrapped) {
          callbacks.onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    )
  );

  return () => {
    unsubscribers.forEach((fn) => fn());
  };
}

export async function cloudUpdatePlanSettings(
  uid: string,
  payload: { monthlyBudget: number; strategy: PayoffStrategy; downSplitPct: number }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      monthlyBudget: clampNum(payload.monthlyBudget, 0, BLUEPRINT_LIMITS.MAX_BUDGET, 0),
      strategy: payload.strategy === 'snowball' ? 'snowball' : 'avalanche',
      downSplitPct: clampNum(payload.downSplitPct, 0, 100, 0),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudUpdateCarConfig(uid: string, carConfig: CarConfig): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      carConfig: sanitizeCarConfig(carConfig),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudUpdateTrueCostConfig(
  uid: string,
  trueCostConfig: TrueCostConfig
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      trueCostConfig: sanitizeTrueCostConfig(trueCostConfig),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudUpsertDebt(
  uid: string,
  debt: DebtAccount,
  isExisting: boolean
): Promise<void> {
  const debtId = sanitizeId(debt.id, 'debt');
  const path = `users/${uid}/debts/${debtId}`;
  const clean = sanitizeDebtPayload(debt);
  try {
    if (isExisting) {
      await updateDoc(doc(db, 'users', uid, 'debts', debtId), {
        type: clean.type,
        institution: clean.institution,
        name: clean.name,
        balance: clean.balance,
        apr: clean.apr,
        minPayment: clean.minPayment,
        dueDay: clean.dueDay,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'debts', debtId), {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function cloudToggleDebtPaidMonth(
  uid: string,
  debtId: string,
  paidMonths: string[]
): Promise<void> {
  const cleanId = sanitizeId(debtId, 'debt');
  const path = `users/${uid}/debts/${cleanId}`;
  const cleanMonths = paidMonths
    .filter((m) => BLUEPRINT_LIMITS.MONTH_KEY_PATTERN.test(m))
    .slice(-BLUEPRINT_LIMITS.PAID_MONTHS_MAX);
  try {
    await updateDoc(doc(db, 'users', uid, 'debts', cleanId), {
      paidMonths: cleanMonths,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudRecordPayment(
  uid: string,
  debt: DebtAccount,
  nextBalance: number,
  nextPaidMonths: string[],
  log: Omit<PaymentLog, 'createdAtIso'>
): Promise<void> {
  const debtId = sanitizeId(debt.id, 'debt');
  const paymentId = sanitizeId(log.id, 'pay');
  const path = `users/${uid}/payments/${paymentId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid, 'debts', debtId), {
      balance: clampNum(nextBalance, 0, BLUEPRINT_LIMITS.MAX_BALANCE, 0),
      paidMonths: nextPaidMonths
        .filter((m) => BLUEPRINT_LIMITS.MONTH_KEY_PATTERN.test(m))
        .slice(-BLUEPRINT_LIMITS.PAID_MONTHS_MAX),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'payments', paymentId), {
      ownerId: uid,
      debtId,
      debtName: log.debtName.trim().slice(0, BLUEPRINT_LIMITS.NAME_MAX_LEN) || 'บัญชีหนี้',
      institution: log.institution.trim().slice(0, BLUEPRINT_LIMITS.INSTITUTION_MAX_LEN) || 'อื่นๆ',
      amount: clampNum(log.amount, 1, BLUEPRINT_LIMITS.MAX_BALANCE, 1),
      principalPaid: clampNum(log.principalPaid, 0, BLUEPRINT_LIMITS.MAX_BALANCE, 0),
      interestPaid: clampNum(log.interestPaid, 0, BLUEPRINT_LIMITS.MAX_BALANCE, 0),
      monthKey: log.monthKey,
      note: log.note.trim().slice(0, BLUEPRINT_LIMITS.NOTE_MAX_LEN),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function cloudDeleteDebt(uid: string, debtId: string): Promise<void> {
  const cleanId = sanitizeId(debtId, 'debt');
  const path = `users/${uid}/debts/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'debts', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudUpsertSnapshot(
  uid: string,
  snap: MonthlySnapshot,
  isExisting: boolean
): Promise<void> {
  const snapId = sanitizeId(snap.id, 'snap');
  const path = `users/${uid}/snapshots/${snapId}`;
  const cleanLabel = snap.label.trim().slice(0, BLUEPRINT_LIMITS.SNAPSHOT_LABEL_MAX_LEN) || 'ล่าสุด';
  const cleanTotal = clampNum(snap.total, 0, BLUEPRINT_LIMITS.MAX_BALANCE, 0);
  const cleanOrder = clampNum(snap.monthOrder, 0, 9999999999999, Date.now());
  try {
    if (isExisting) {
      await updateDoc(doc(db, 'users', uid, 'snapshots', snapId), {
        label: cleanLabel,
        total: cleanTotal,
        monthOrder: cleanOrder,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'snapshots', snapId), {
        ownerId: uid,
        label: cleanLabel,
        total: cleanTotal,
        monthOrder: cleanOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function cloudDeleteSnapshot(uid: string, snapId: string): Promise<void> {
  const cleanId = sanitizeId(snapId, 'snap');
  const path = `users/${uid}/snapshots/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'snapshots', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudDeletePayment(uid: string, paymentId: string): Promise<void> {
  const cleanId = sanitizeId(paymentId, 'pay');
  const path = `users/${uid}/payments/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'payments', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudReplaceEntireWorkspace(
  uid: string,
  nextState: WorkspaceState
): Promise<void> {
  const path = `users/${uid}`;
  try {
    // 1. Update workspace settings
    await updateDoc(doc(db, 'users', uid), {
      monthlyBudget: clampNum(nextState.monthlyBudget, 0, BLUEPRINT_LIMITS.MAX_BUDGET, 0),
      strategy: nextState.strategy === 'snowball' ? 'snowball' : 'avalanche',
      downSplitPct: clampNum(nextState.downSplitPct, 0, 100, 0),
      carConfig: sanitizeCarConfig(nextState.carConfig),
      trueCostConfig: sanitizeTrueCostConfig(nextState.trueCostConfig),
      updatedAt: serverTimestamp(),
    });

    // 2. Read existing subcollection docs (scoped with ownerId) and replace cleanly
    const [oldDebts, oldSnaps, oldPays] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'debts'), where('ownerId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'users', uid, 'snapshots'), where('ownerId', '==', uid), limit(60))),
      getDocs(query(collection(db, 'users', uid, 'payments'), where('ownerId', '==', uid), limit(100))),
    ]);

    const batch = writeBatch(db);
    oldDebts.docs.forEach((d) => batch.delete(d.ref));
    oldSnaps.docs.forEach((d) => batch.delete(d.ref));
    oldPays.docs.forEach((d) => batch.delete(d.ref));

    for (const debt of nextState.debts.slice(0, 50)) {
      const debtId = sanitizeId(debt.id, 'debt');
      batch.set(doc(db, 'users', uid, 'debts', debtId), {
        ownerId: uid,
        ...sanitizeDebtPayload(debt),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const snap of nextState.snapshots.slice(0, 36)) {
      const snapId = sanitizeId(snap.id, 'snap');
      batch.set(doc(db, 'users', uid, 'snapshots', snapId), {
        ownerId: uid,
        label: snap.label.trim().slice(0, BLUEPRINT_LIMITS.SNAPSHOT_LABEL_MAX_LEN) || 'ล่าสุด',
        total: clampNum(snap.total, 0, BLUEPRINT_LIMITS.MAX_BALANCE, 0),
        monthOrder: clampNum(snap.monthOrder, 0, 9999999999999, Date.now()),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const pay of nextState.payments.slice(0, 50)) {
      const payId = sanitizeId(pay.id, 'pay');
      batch.set(doc(db, 'users', uid, 'payments', payId), {
        ownerId: uid,
        debtId: sanitizeId(pay.debtId, 'debt'),
        debtName: pay.debtName.trim().slice(0, BLUEPRINT_LIMITS.NAME_MAX_LEN) || 'บัญชีหนี้',
        institution: pay.institution.trim().slice(0, BLUEPRINT_LIMITS.INSTITUTION_MAX_LEN) || 'อื่นๆ',
        amount: clampNum(pay.amount, 1, BLUEPRINT_LIMITS.MAX_BALANCE, 1),
        principalPaid: clampNum(pay.principalPaid, 0, BLUEPRINT_LIMITS.MAX_BALANCE, 0),
        interestPaid: clampNum(pay.interestPaid, 0, BLUEPRINT_LIMITS.MAX_BALANCE, 0),
        monthKey: BLUEPRINT_LIMITS.MONTH_KEY_PATTERN.test(pay.monthKey) ? pay.monthKey : '2026-12',
        note: pay.note.trim().slice(0, BLUEPRINT_LIMITS.NOTE_MAX_LEN),
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
