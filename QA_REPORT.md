# Cashbook API — QA bug-hunt report

**Date:** 2026-12-16 · **Build:** `staging` @ 53d6783 + uncommitted throttler removal · **Target:** `http://localhost:4000/api/v1` · **Mail:** maildev

## Summary

| Severity | Count |
|---|---|
| Critical | 2 |
| High | 9 |
| Medium | 14 |
| Low | 13 |

All 136 endpoints were exercised with black-box scripts that call the live API, using two or more users at a time to test tenant isolation. Each finding below was reproduced against the running server. Business-logic expectations marked *(confirmed)* were agreed with the product owner during the session.

**Fix first:** C1 (logs users out of every device), C2 (cross-tenant data and PIN-hash leak), and H1 (PIN lock does not protect data). Then fix the money-integrity group: H2–H5.

### Test environment notes
- **Cloudinary is not configured** in dev. Every upload endpoint (avatars, person, place and collection images, attachments) returns 500, so uploads were only tested up to the type check.
- **The rate limiter (`@nestjs/throttler`) was removed** on request before this run. This makes M1, M2 and M5 easier to exploit. Restore some limiting before production.
- Ids and amounts quoted below come from the test run. Repro steps use placeholders.

---

## Critical

### C1 — Tokens minted in the same second are identical; a normal refresh can log the user out everywhere
- **Where:** `auth.service.ts` `generateTokens`; JWT payload `{sub, email, tokenVersion, type}`
- **Repro:**
  1. `POST /auth/login`.
  2. Within the same second, `POST /auth/refresh`. Both responses carry byte-identical refresh tokens, so they produce the same hash row.
  3. After more than 30 s, refresh again with the first token.
- **Actual:** The server treats step 3 as token reuse and returns "All sessions revoked", logging the user out of every device. Two devices that log in within the same second also share one token, and their parallel refreshes fail.
- **Expected:** Every issued token is unique.
- **Fix:** Add `jti: randomUUID()` to both the access and refresh payloads. This is one line. *Note:* the reuse-detection added in 53d6783 turned this from a latent issue into user-visible logouts.

### C2 — Any user can read any other user's profile, including the PIN hash
- **Where:** `POST /shared-funds/:id/contributions` and promote-contributor (`contributorProfileId`); `GET /profiles`; `GET /profiles/:id`
- **Repro:**
  1. User A creates a shared fund.
  2. User A posts a contribution with `contributorProfileId` set to any profile UUID belonging to user B. The server answers 201.
  3. `GET /shared-funds/:id`.
- **Actual:** The response embeds B's full profile entity, including `pinHash`, `userId` and settings. Separately, the owner's own `GET /profiles` and `GET /profiles/:id` also return `pinHash`.
- **Expected:** A foreign profile is rejected or reduced to `{id, name, avatar}`, and `pinHash` never leaves the server.
- **Fix:**
  - Mark `pinHash` with `select: false` in `ProfileEntity`.
  - Validate `contributorProfileId`: it must belong to the creator's user or be an invited participant.
  - Serialize embedded profiles to a minimal shape.
- **Impact:** A short numeric PIN hash can be brute-forced offline in seconds, which defeats H1 even after H1 is fixed.

---

## High

### H1 — Profile PIN lock does not protect the API *(confirmed: if a PIN is set it must gate the API)*
- **Where:** `ProfileContextGuard`; `POST /profiles/:id/verify-pin`
- **Repro:** Enable a lock and PIN on a profile. Call `GET /accounts` (or any profile-scoped route) with only the JWT and `X-Profile-ID`.
- **Actual:** All data is returned. `verify-pin` only answers yes or no and issues nothing, and no guard checks the lock.
- **Expected:** When `isLockEnabled`, profile-scoped routes require proof of a recent PIN unlock.
- **Fix:** Have `verify-pin` return a short-lived unlock token (a signed JWT with `{profileId, sub}`, or a server-side record). `ProfileContextGuard` then requires it for locked profiles. This needs C2 and M5 fixed too.

### H2 — Reversing already-spent income or transfer drives the account negative *(confirmed: must be blocked)*
- **Where:** `TransactionsService.reverse()`
- **Repro:** Record income of 1000 into account A, then an expense of 1000. Reverse the income.
- **Actual:** 201, and the balance goes negative. The same happens for the incoming leg of a transfer (we saw -500).
- **Expected:** 400 "insufficient balance", the same check expenses get. This applies to every account (and fund) that the reversal debits.
- **Fix:** Before `writeReversal`, run the existing balance check inside the same DB transaction, for each leg that removes money.

### H3 — `PATCH /transactions/:id/metadata` can move money in or out of a fund with no balance check
- **Repro:** Take an expense and PATCH its metadata `fundId` to a fund that does not hold the money.
- **Actual:** 200. The fund balance went to -400.
- **Expected:** Metadata edits must not change ledger effects. Otherwise, re-validate the balances like a new posting.
- **Fix:** Remove `fundId` (and any other balance-affecting field) from the metadata DTO. Changing it should be done by reversing and reposting.

### H4 — Creating a fund with `initialAmount` writes an unlinked transfer pair
- **Where:** `FundsService.create`
- **Repro:** Create a fund with `initialAmount: 3000`, then reverse one of the two generated legs.
- **Actual:** Only that leg is reversed, so 3000 disappears from the books.
- **Expected:** The two legs are linked like every other transfer: set `linkedTransactionId`, which `reverse()` already follows.
- **Fix:** Reuse the linked-leg helper used by `transferPurpose` and account transfers.

### H5 — `POST /funds/:id/transfer` can partially commit
- **Repro:** Transfer between funds where a later step fails validation.
- **Actual:** The response is 400, but the target fund had already gone from 0 to 3600.
- **Expected:** Nothing is written.
- **Fix:** Wrap the whole operation in `dataSource.transaction()` and use that `manager` for every read and write.

### H6 — A shared fund can be linked to another tenant's account or fund, which is then returned in full
- **Repro:** `POST /shared-funds` (or PATCH) with `accountId` or `fundId` taken from user B, then `GET /shared-funds/:id`.
- **Actual:** 201, and the response embeds B's account or fund entity.
- **Fix:** Check that the ids belong to the creator's profile, as accounts and transactions already do.

### H7 — Templates accept another tenant's ids and embed the foreign entity
- **Repro:** `POST /templates {accountId: <user B's account>}`, then `GET /templates/:id`.
- **Actual:** 201, and the response embeds B's account object. Execution then fails with 404, but the data has already leaked.
- **Fix:** Validate `accountId`, `fundId`, `placeId`, `collectionId` and the category on create and update, against the active profile.

### H8 — Profile base currency can change while accounts keep the old currency
- **Repro:** Profile in XAF with an XAF account. PATCH the profile currency to NGN, then post an NGN transaction to the XAF account.
- **Actual:** 201. The account now mixes currencies, so totals and reports add NGN and XAF as if they were the same unit.
- **Fix:** Block the currency change while the profile has accounts or transactions, or require the transaction currency to equal the account currency (better: do both).

### H9 — No password strength rules
- **Where:** register, change-password, reset-password, link-account
- **Actual:** One-character passwords are accepted everywhere.
- **Fix:** Add one shared validator (for example a minimum of 8 characters and a maximum of 72 bytes, which also fixes L3) and apply it to all four DTOs.

---

## Medium

| # | Area | Finding | Repro / actual | Fix |
|---|---|---|---|---|
| M1 | auth | Reset token is replayable for 15 min | Use the same `resetToken` in `POST /auth/reset-password` twice. Both calls succeed. | Delete or mark the token used on first use. |
| M2 | auth | Account enumeration | `forgot-password` and `resend-otp` answer differently for unknown and known emails. | Always return the same 200 message. |
| M3 | auth | Logout on one device logs out all devices | After logout on device 1, device 2's refresh fails. | Revoke only the presented refresh token. Keep "log out everywhere" as a separate endpoint. |
| M4 | auth | `link-account` sets a new password without revoking sessions | Other sessions stay valid after the credential change. | Revoke the other sessions, as change-password does. |
| M5 | profiles | PIN brute force is unlimited | No attempt counter on PIN checks, and the throttler is now removed. | Add an attempt counter with lockout on the profile, like the OTP's 5-try lock. |
| M6 | profiles | Lock can be enabled with no PIN | `isLockEnabled: true` without `pin` → 201. The profile is "locked" with nothing to unlock it. | Require `pin` when the lock is on. |
| M7 | general | Unhandled 500s | Non-uuid `:id` on `GET/PATCH /profiles/:id`, `/set-default`, `/forgot-pin` and `/avatar`. Non-uuid `X-Profile-ID` header. Strings longer than the varchar column. `amount: 1e20` (numeric overflow). Each returns 500 with the raw Postgres message. Every other module's `:id` routes correctly return 4xx. | Use `ParseUUIDPipe` on the profile routes. Validate the header as UUID in `ProfileContextGuard`. Add `@MaxLength` matching the columns. Add `@Max` on amounts. |
| M8 | accounts | Fractional amounts for 0-decimal currencies | XAF `initialBalance: 100.75` and a transfer of `0.5` are accepted. Reconcile stored `0.3999999999996362`. | Validate amount decimals against the currency's minor units, and compute the reconcile difference with `Decimal`. |
| M9 | accounts | Reconcile accepts a negative actual balance | Reconcile to a negative balance → 201. | Add `@Min(0)`, unless overdraft accounts are intended. |
| M10 | transactions | Generic `POST /transactions` accepts `adjustment`, `transfer`, `debt` and `write_off` | These skip the rules of their dedicated endpoints (no linked leg, no person, no debt check). | Restrict the generic endpoint to `income`, `expense` and `gift`. *(open question — see below)* |
| M11 | accounts | Account statement drops its `account` header | The statement returns only `data[]` and `meta`. The account/current balance block is stripped by `ResponseInterceptor`'s pagination flattening. | Return the header under a separate key, or let the interceptor keep extra keys. |
| M12 | people | Overpaying a debt silently flips its direction *(confirmed: the user must choose)* | A repayment above the outstanding debt → 201, and now the other side owes the excess. | Reject overpayment unless the request says what to do with the excess, e.g. `overpayment: 'gift' \| 'new_debt'`. |
| M13 | shared-funds | Any status transition is allowed | PATCH `cancelled → open` and `closed → draft` both return 200. | Add an allowed-transitions map. |
| M14 | auth | Access token still works after logout | It stays valid until it expires. | Shorten the TTL, or check `tokenVersion` in `JwtStrategy`, which already loads the user. |

## Low

| # | Area | Finding |
|---|---|---|
| L1 | auth | The public `resend-otp` endpoint will mail any OTP type to any registered address, and it still sends verification codes to already-verified users. |
| L2 | profiles | A PIN reset OTP requested for profile A can reset the PIN of profile B, as long as both belong to the same user. The OTP is not bound to the profile. |
| L3 | auth | Passwords longer than 72 bytes are silently truncated by bcrypt, so two different long passwords both log in. |
| L4 | profiles | `pin` sent without `isLockEnabled` is silently discarded with 201, so the user thinks a PIN is set. |
| L5 | transactions | Transactions can be dated far in the future. *(open question)* |
| L6 | various | Attachment `fileUrl` and person, place and collection image fields accept any string, including `javascript:` URLs and other hosts. Restrict them to `https:` and your Cloudinary host. |
| L7 | uploads | The upload type check trusts the client-sent mimetype (a PDF was accepted as an avatar). Sniff the magic bytes instead. |
| L8 | people | The person transactions endpoint returns `{items,total,...}` instead of the standard `data[]` + `meta` shape. |
| L9 | collections | `endDate` before `startDate` is accepted. |
| L10 | collections | Transactions can still be added to a `closed` or `cancelled` collection. Only `archivedAt` is checked. |
| L11 | reports | `startDate` after `endDate` returns 200 with zeros instead of a 400. |
| L12 | categories/tags | `generateSlug` drops every character outside a–z and 0–9. So names like `!!!` and `🍕`, any two Arabic or Chinese names, or `Food` and `food!` produce the same slug, and the second create fails with a misleading "Category with name '🍕' already exists". |
| L13 | docs | Swagger shows no fields for `TransferFundsDto` and `ReconcileAccountDto`. |

---

## Open questions for product
1. Should future-dated transactions be allowed (planned payments), or limited to today plus a small margin? (L5)
2. Which types should the generic `POST /transactions` accept? We assumed only income, expense and gift. (M10)

## Decided during the session (not bugs)
- Archived transactions **keep counting** in balances. They are hidden from lists and reports only.

## Verified working
- Tenant isolation (IDOR) on accounts, transactions, people, funds, pots, categories, tags, places, collections and templates (read, update, delete and use-in-transaction).
- Splits.
- Transfer leg linking and reversal of both legs.
- Parallel withdrawals and refunds are serialized; no double-spend.
- Reconcile basics.
- Archived categories are refused on new transactions.
- Places with history cannot be deleted.
- Place and collection summaries exclude reversed rows.
- Internal transfers and fund moves are excluded from report and dashboard income.
- Single focus collection.
- Category sharing limited to the user's own profiles.
- System categories are protected.
- OTP lockout after 5 attempts.
- `alg=none` tokens rejected.
- HttpOnly refresh cookie.
- SQL search is parameterized.
- Reference endpoints and health check do not leak config.

---

## Fix log (2026-12-16)

All findings above were fixed except **L5**, which waits on the open question. Every fix was checked against a patched server by a regression script with one check per finding: 61 checks, all passing. The earlier bug-hunt scripts were re-run and found no regressions.

### Behaviour changes the app must adopt
- **PIN-locked profiles:**
  - `POST /profiles/:id/verify-pin` now returns `unlockToken`. Send it as the `X-Profile-Unlock` header on every request for that profile.
  - Without the header, a locked profile answers **423** `PROFILE_LOCKED`. This applies to all profile-scoped routes, plus `PATCH`, `DELETE` and the avatar upload on `/profiles/:id`.
  - The token lasts 12 h. It is tied to the device's login session and to the current PIN, so it stops working on logout and when the PIN changes.
- **PIN attempts:** after 5 wrong PINs, the PIN is locked for 15 minutes (**429** `PIN_ATTEMPTS_EXCEEDED`). Resetting the PIN by email clears the lock.
- **Passwords** (register, change, reset, link): 8–72 bytes, with at least one letter and one digit.
- **Logout** ends only the current device's session, and that device's access token stops working immediately. `POST /auth/logout-all` still ends every session.
- **Forgot-password and resend-otp** always return the same message. `resend-otp` sends only:
  - verification codes to unverified accounts;
  - reset codes;
  - linking codes to accounts that have no password.
- **`POST /transactions`** (and templates) accept only `income`, `expense` and `gift`. A transaction's currency must equal its account's currency.
- **`PATCH /transactions/:id/metadata`** no longer accepts `fundId`.
- **Debt repayment:** if the amount is above the outstanding debt, it is refused unless the request includes `overpayment: 'gift' | 'new_debt'`. With `gift`, the request records a repayment up to the debt plus a gift for the rest.
- **Image, avatar and attachment URLs** must be `https:`. Avatar and image uploads accept images only, and every upload's content is checked against its declared type.
- **`GET /people/:id/transactions`** now uses the standard `data[]` + `meta` shape. Account statements keep their `account` header.
- **Profile currency** cannot change once the profile has any account or transaction.
- **Invalid ids and values** that the database rejects (bad uuid, text too long, number out of range) now return 400 instead of 500.

### Noticed while fixing (not changed)
- ~~When a profile already has a fund, a new fund's `initialAmount` is always taken from the default fund.~~ **Fixed:** without `sourceFundId`, the amount now comes from the account's unassigned cash (balance minus what funds hold there). With `sourceFundId`, it comes from that fund.
- Shared funds created before this fix may still point at another tenant's account or fund. New links are validated.
