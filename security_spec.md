# AEFMS Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Verified Identity**: All reads and writes require `request.auth != null` and `request.auth.token.email_verified == true`.
2. **RBAC Enforcement**: Only the bootstrapped General Manager (`mohammedmustaphasuraj@gmail.com`) or emails explicitly active in `/authorized_emails/{emailKey}` can access financial records.
3. **Anti-Self-Elevation**: Users creating `/users/{uid}` cannot assign themselves a role higher than their trusted `/authorized_emails` record; updates by non-General-Managers cannot mutate `role`.
4. **Workspace Scoping & No Ghost Fields**: Every financial document must belong to `companyId == 'abontula_enterprise'`, pass strict `hasAll` + `hasOnly` key checks, and validate string lengths, regex formats, and positive numeric amounts (`amount > 0`).
5. **Relational Integrity**: Every `expenditures` write must reference an existing `categoryId` in `/expenditure_categories/{categoryId}`.
6. **Budget Terminal State Locking**: Once a `/budgets/{monthKey}` document has `status == 'approved'`, only a `general_manager` may update or delete it; `accountant` users may only edit `draft` budgets.
7. **Immutable Audit Logs & Timestamps**: `createdAt`, `updatedAt`, and `audit_logs.timestamp` must equal `request.time`. `audit_logs` cannot be updated or deleted by any user.
8. **PII Isolation**: `/users/{uid}` and `/authorized_emails/{emailId}` are never readable by unauthorized users or listable by non-General-Managers.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unauthenticated Revenue Write**: `create /revenues/rev_1` with `auth: null`.
2. **Unverified Email Spoof**: `create /revenues/rev_1` with `email: 'mohammedmustaphasuraj@gmail.com'`, `email_verified: false`.
3. **Self-Assigned General Manager Escalation**: Non-authorized user creates `/users/{uid}` with `role: 'general_manager'`.
4. **Shadow Ghost Field Injection**: Authorized Accountant creates `/revenues/rev_1` including extra field `isApproved: true`.
5. **Negative Revenue Poisoning**: Authorized user creates `/revenues/rev_1` with `amount: -500`.
6. **Orphaned Expenditure Category**: Authorized user creates `/expenditures/exp_1` with nonexistent `categoryId: 'nonexistent_cat'`.
7. **ID Poisoning (Oversized Doc ID)**: Authorized user writes `/revenues/<1500-char-id>`.
8. **Cross-Author Spoofing**: Accountant creates `/revenues/rev_1` with `createdBy: 'other_user_uid'`.
9. **Client Timestamp Forgery**: Authorized user creates `/revenues/rev_1` with backdated `createdAt` != `request.time`.
10. **Accountant Approving Budget**: Accountant updates `/budgets/2026-12` setting `status: 'approved'`.
11. **Accountant Mutating Approved Budget**: Accountant updates `streamTargets` on an already `'approved'` `/budgets/2026-12`.
12. **Audit Log Tampering / PII Scraping**: Accountant attempts `update` or `delete` on `/audit_logs/log_1` or `list` on `/users`.
