/**
 * Phase 0 Security Rules Test Specification for DEBT OS.
 * Documents the Dirty Dozen adversarial payloads that MUST return PERMISSION_DENIED.
 */

export interface SecurityTestCase {
  id: string;
  pillar: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 'DD-01',
    pillar: 'Master Gate / Auth',
    operation: 'get',
    path: '/users/user_a/debts/debt_1',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    pillar: 'Verified Users',
    operation: 'create',
    path: '/users/user_a',
    auth: { uid: 'user_a', email_verified: false },
    payload: { ownerId: 'user_a', monthlyBudget: 50000 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    pillar: 'Secure List Queries / PII Isolation',
    operation: 'list',
    path: '/users/user_a/debts',
    auth: { uid: 'user_b', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    pillar: 'Identity Integrity',
    operation: 'create',
    path: '/users/user_a/debts/debt_1',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_b', name: 'Spoofed Card' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    pillar: 'Validation Blueprints / Shadow Field',
    operation: 'create',
    path: '/users/user_a/debts/debt_2',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', isAdmin: true, name: 'Shadow' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    pillar: 'Master Gate / Orphaned Write',
    operation: 'create',
    path: '/users/user_orphan/debts/debt_1',
    auth: { uid: 'user_orphan', email_verified: true },
    payload: { ownerId: 'user_orphan', name: 'No Parent' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    pillar: 'Path Variable Hardening',
    operation: 'create',
    path: `/users/user_a/debts/${'x'.repeat(150)}`,
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', name: 'Long ID' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    pillar: 'Temporal Integrity',
    operation: 'create',
    path: '/users/user_a/snapshots/snap_1',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', label: 'ธ.ค. 69', total: 900000, createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    pillar: 'Immortal Fields',
    operation: 'update',
    path: '/users/user_a/debts/debt_1',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_b' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    pillar: 'Value Poisoning',
    operation: 'update',
    path: '/users/user_a/debts/debt_1',
    auth: { uid: 'user_a', email_verified: true },
    payload: { balance: -10000 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    pillar: 'Total Array Guarding',
    operation: 'update',
    path: '/users/user_a/debts/debt_1',
    auth: { uid: 'user_a', email_verified: true },
    payload: { paidMonths: Array.from({ length: 30 }, (_, i) => `2026-${String(i).padStart(2, '0')}`) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    pillar: 'Terminal State / Immutable Ledger',
    operation: 'update',
    path: '/users/user_a/payments/pay_1',
    auth: { uid: 'user_a', email_verified: true },
    payload: { amount: 999999 },
    expected: 'PERMISSION_DENIED',
  },
];
