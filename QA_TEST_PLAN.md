# Cashbook Backend QA Test Plan

## 1. Application Understanding
Cashbook is an offline-first financial event management system modeled around real-life financial concepts:
- **Accounts:** Physical storage of money (Wallets, Bank).
- **Funds:** Logical ownership of money (Travel, Projects).
- **Transactions:** The single source of truth for all money movements (no manual balances).
- **People & Debt:** Borrowing and lending money tracking.
- **Collections, Places, Tags:** Organizational concepts for transactions.

The backend exposes a REST API via NestJS to support mobile/web clients. It relies heavily on strict business rules for immutability of financial records and offline synchronization.

## 2. Documentation Analyzed
- **01 Domain** (Core models: Accounts, Funds, Transactions)
- **02 Use Cases** (Scenarios for Accounts, Funds, Expenses, Shared Funds, Sync)
- **03 Business Rules** (Core Invariants, Zero-negative balances, Sync resolution)

## 3. Endpoint Inventory

### Auth
- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/google`
- `POST /auth/verify-email`
- `POST /auth/resend-otp`
- `POST /auth/refresh`
- `POST /auth/logout`
- `POST /auth/logout-all`
- `POST /auth/change-password`
- `POST /auth/forgot-password`
- `POST /auth/reset-password`
- `POST /auth/link-account`
- `GET /auth/me`

### Profiles
- `POST /profiles`
- `GET /profiles`
- `GET /profiles/:id`
- `PATCH /profiles/:id`
- `DELETE /profiles/:id`
- `POST /profiles/:id/set-default`
- `POST /profiles/:id/verify-pin`
- `POST /profiles/:id/change-pin`
- `POST /profiles/:id/avatar`

### Accounts
- `GET /accounts`
- `GET /accounts/:id`
- `POST /accounts`
- `PATCH /accounts/:id`
- `POST /accounts/:id/default`
- `POST /accounts/:id/archive`
- `POST /accounts/:id/unarchive`
- `DELETE /accounts/:id`
- `POST /accounts/transfer`
- `POST /accounts/:id/reconcile`
- `GET /accounts/:id/statement`

### Transactions
- `GET /transactions`
- `GET /transactions/:id`
- `POST /transactions`
- `POST /transactions/:id/reverse`
- `PATCH /transactions/:id/metadata`
- `POST /transactions/:id/attachments`
- `POST /transactions/:id/archive`
- `POST /transactions/:id/unarchive`
- `DELETE /transactions/:id`

### Funds
- `GET /funds`
- `GET /funds/:id`
- `GET /funds/:id/breakdown`
- `POST /funds`
- `POST /funds/:id/transfer`
- `PATCH /funds/:id`
- `POST /funds/:id/default`
- `POST /funds/:id/archive`
- `POST /funds/:id/unarchive`
- `DELETE /funds/:id`
- `POST /funds/transfer`
- `POST /funds/:id/deposit`
- `POST /funds/:id/withdraw`
- `GET /funds/:id/statement`

### Shared Funds
- `GET /shared-funds`
- `GET /shared-funds/:id`
- `POST /shared-funds`
- `PATCH /shared-funds/:id`
- `PATCH /shared-funds/:id/contributor-name`
- `POST /shared-funds/:id/promote-contributor`
- `POST /shared-funds/:id/cancel`
- `POST /shared-funds/:id/archive`
- `POST /shared-funds/:id/unarchive`
- `DELETE /shared-funds/:id`
- `POST /shared-funds/:id/contributions`
- `POST /shared-funds/:id/withdrawals`

### People
- `GET /people`
- `GET /people/:id`
- `GET /people/:id/debt-summary`
- `POST /people`
- `PATCH /people/:id`
- `POST /people/:id/archive`
- `POST /people/:id/unarchive`
- `DELETE /people/:id`
- `POST /people/:id/image`
- `POST /people/:id/lend`
- `POST /people/:id/borrow`
- `POST /people/:id/repay`
- `POST /people/:id/gift`
- `POST /people/:id/write-off`
- `GET /people/:id/transactions`

### Categories & Tags
- `GET /categories` & `GET /tags`
- `GET /categories/:slug` & `GET /tags/:slug`
- `POST /categories` & `POST /tags`
- `PATCH /categories/:slug` & `PATCH /tags/:slug`
- `POST /categories/:slug/share` & `POST /tags/:slug/share`
- `GET /categories/:slug/shares` & `GET /tags/:slug/shares`
- `POST /categories/:slug/archive` & `POST /tags/:slug/archive`
- `POST /categories/:slug/unarchive` & `POST /tags/:slug/unarchive`
- `DELETE /categories/:slug` & `DELETE /tags/:slug`

### Collections
- `GET /collections`
- `GET /collections/focus`
- `GET /collections/:id`
- `POST /collections`
- `PATCH /collections/:id`
- `POST /collections/:id/focus`
- `POST /collections/:id/unfocus`
- `POST /collections/:id/archive`
- `POST /collections/:id/unarchive`
- `DELETE /collections/:id`

### Places
- `GET /places`
- `GET /places/:id`
- `POST /places`
- `PATCH /places/:id`
- `POST /places/:id/archive`
- `POST /places/:id/unarchive`
- `DELETE /places/:id`
- `POST /places/:id/image`

### Templates
- `POST /templates`
- `GET /templates`
- `GET /templates/:id`
- `PATCH /templates/:id`
- `DELETE /templates/:id`
- `POST /templates/:id/execute`

### Sync
- `POST /sync/push`
- `POST /sync/pull`

### Dashboard & Reports & Health
- `GET /dashboard`
- `GET /reports/summary`
- `GET /health`

## 4. Module-by-Module Testing Strategy
- **Auth:** End-to-end token verification, rate limit bypassing, session isolation.
- **Profiles:** Default profile validation, enforcing cross-profile boundaries.
- **Accounts:** Strict balance verifications after transactions. State tests on archival/deletion.
- **Transactions:** The core. Reverse transaction logic, preventing double reversals, edge-case financial inputs (NaN, negatives, very large numbers).
- **Funds/Shared Funds:** Permissions checking (contributor vs. owner), complex multi-account deposit/withdraw mapping.
- **People:** Debt lifecycle testing. Repaying beyond total debt, writing off partial debt, etc.
- **Others (Tags, Places, Collections):** Basic CRUD, relationship validation (do they cascade or prevent deletion?), slug uniqueness.

## 5. Test Data Strategy
- Create helper functions/factories for setting up test data dynamically (e.g., `createTestUser`, `createTestProfile`, `createTestAccount`).
- Tests must not rely on pre-existing data.
- E2E tests should start by provisioning their own auth token and context.

## 6. Database Strategy
- Use SQLite or isolated PostgreSQL schema per test suite, depending on project setup.
- Truncate or drop tables between suites/tests using `beforeAll` and `afterAll` hooks to maintain a pristine state.

## 7. Authentication Strategy
- Helper `authenticateTestUser()` will return a JWT.
- For negative tests, pass tampered JWTs, expired JWTs, or no `Authorization` headers.

## 8. Authorization Strategy
- Validate IDOR explicitly. User A must not fetch, modify, or delete Profile/Account/Transaction owned by User B.
- Validated via two test accounts per relevant suite.

## 9. Business Invariant Strategy
- Transaction sums = Account Balances.
- Cannot reverse a reversed transaction.
- Cannot delete an account that has active non-archived transactions.
- Re-calculate balances manually in tests to assert they match the API responses.

## 10. Edge-case Strategy
- Injecting `null`, empty string, exceedingly long strings, `0`, negative decimals.
- Sending malformed UUIDs/IDs to check 400 responses.

## 11. Security Testing Strategy
- Role checks (owner vs. contributor).
- Path traversal in uploads (`/image`, `/attachments`).
- Testing if soft deletes leak via listing endpoints.

## 12. Workflow Testing Strategy
- Tests that replicate user sessions. E.g., Register -> Create Account -> Fund Account -> Create Expense -> Refund -> Archive Account.

## 13. Proposed Test Directory Structure
```text
test/
├── auth/
│   └── auth.e2e-spec.ts
├── profiles/
│   └── profiles.e2e-spec.ts
├── accounts/
│   ├── accounts-crud.e2e-spec.ts
│   └── accounts-workflow.e2e-spec.ts
├── transactions/
│   ├── transactions-crud.e2e-spec.ts
│   └── transactions-reversal.e2e-spec.ts
├── funds/
│   └── funds.e2e-spec.ts
├── shared-funds/
│   └── shared-funds.e2e-spec.ts
├── people/
│   └── people-debt.e2e-spec.ts
├── categories-tags/
│   ├── categories.e2e-spec.ts
│   └── tags.e2e-spec.ts
├── collections/
│   └── collections.e2e-spec.ts
├── places/
│   └── places.e2e-spec.ts
├── templates/
│   └── templates.e2e-spec.ts
├── sync/
│   └── sync.e2e-spec.ts
├── dashboard/
│   └── dashboard.e2e-spec.ts
├── reports/
│   └── reports.e2e-spec.ts
└── helpers/
    ├── e2e-setup.ts
    └── test-factories.ts
```

## 14. Proposed Test Files
*See structure above.* The complex ones (accounts, transactions, people, funds) will be split if file size gets too large.

## 15. Testing Tools/Libraries
- **Jest:** Test runner.
- **Supertest:** HTTP assertion.
- **NestJS Testing Module:** Bootstrapping the app context.

## 16. How Tests Will Be Executed
Using `pnpm run test:e2e` to execute the E2E suites on a test database environment.

## 17. How Test Data Will Be Cleaned
Clearing the database completely after every `describe()` block, or wrapping transactions that rollback in `afterEach()`.

## 18. How External Dependencies Will Be Handled
- Third-party APIs (Google Auth, Cloudinary/Uploads) will be mocked using Jest.
- Email delivery will be mocked (Nodemailer mock).

## 19. Risk Assessment
- High risk: Database state persisting between poorly written tests causing cascading failures.
- Mitigation: Strict teardown procedures.
- High risk: Sync endpoint testing requires complex time/conflict generation.

## 20. Estimated Implementation Order
1. Helpers / Test Infrastructure
2. Auth & Profiles (Baseline)
3. Accounts (Core)
4. Transactions (Core)
5. Funds & Shared Funds
6. People & Debt
7. Categories, Tags, Collections, Places, Templates
8. Dashboard, Reports, Sync, Health

## Test Matrix (Sample Preview)

| Module | Endpoint | Happy Path | Validation | Auth | Authorization | Edge Cases | State | Workflow | Status |
|--------|----------|------------|------------|------|---------------|------------|-------|----------|--------|
| Auth | `POST /auth/register` | ✅ | ✅ | N/A | N/A | ✅ | ✅ | ✅ | TODO |
| Accounts | `POST /accounts` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | TODO |
| Transactions | `POST /transactions/:id/reverse` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | TODO |
