# DEBT OS Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Single-Tenant Ownership**: Every document under `/users/{userId}` and its subcollections (`debts`, `snapshots`, `payments`) is accessible solely by the verified authenticated user whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **Master Gate Relational Sync**: No `debts`, `snapshots`, or `payments` document can be created unless the parent `/users/{userId}` workspace document already exists (`exists(/databases/$(database)/documents/users/$(userId))`) and `incoming().ownerId == userId`.
3. **Zero PII Storage**: No email, phone number, or home address is persisted in Firestore documents; display profile data stays in-memory from Firebase Auth.
4. **Validation Blueprints & Temporal Integrity**: Every `create` requires `createdAt == request.time`; every `update` requires `updatedAt == request.time`, immutable `ownerId` and `createdAt`, and strict `affectedKeys().hasOnly(...)` action allowlists.
5. **Immutable Payment Ledger**: `PaymentLog` documents cannot be mutated after creation (`allow update: if false;`).
6. **Bounded Arrays & Strings**: Every string enforces explicit `.size()` bounds; `paidMonths` list is strictly bounded to `<= 24` entries with string element type verification.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Read/Write**: Anonymous or signed-out client attempts `get` on `/users/u1/debts/d1`.
2. **Unverified Email Bypass**: Authenticated user with `email_verified: false` attempts to create `/users/u1`.
3. **Cross-Tenant Read**: Verified user `u2` attempts `get` or `list` on `/users/u1/debts`.
4. **Identity Spoofing on Create**: Verified user `u1` creates `/users/u1/debts/d1` with `ownerId: "u2"`.
5. **Shadow Field Injection**: Verified user `u1` creates `/users/u1/debts/d1` adding an undeclared key `isAdmin: true`.
6. **Orphaned Subcollection Write**: Verified user `u1` creates `/users/u1/debts/d1` before parent `/users/u1` exists.
7. **ID Poisoning**: Verified user `u1` writes `/users/u1/debts/` with a 200-char or slash-containing ID.
8. **Backdated Timestamp Forge**: Verified user `u1` sends a hardcoded past timestamp instead of `request.time` for `createdAt` / `updatedAt`.
9. **Immutable Field Tampering**: Verified user `u1` updates `/users/u1/debts/d1` attempting to modify `ownerId` or `createdAt`.
10. **Value Poisoning on Allowed Key**: Verified user `u1` updates `balance` to a string `"999999"` or negative number `-5000`.
11. **Unbounded Array / String DoW**: Verified user `u1` pushes 30 entries into `paidMonths` or a 5KB string into `name`.
12. **Payment Ledger Tampering**: Verified user `u1` attempts `update` on an existing `/users/u1/payments/p1` document.
