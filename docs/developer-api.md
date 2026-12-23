# Developer API integration

The admin **Document → Developer** tab contains the detailed Vietnamese and English integration guide, code samples, and current route catalog. Its guide content lives in `apps/admin/src/content/developer-api-guide.ts`. The guide describes the implemented routes, not a separate API specification or a new permission model.

## Environment and base URL

Use an API base URL ending in `/api/v1`, without a trailing slash:

| Deployment | Admin API base |
| --- | --- |
| Production | `https://adminloyalty.trunglocxoay.store/api/v1` |
| Sandbox | `https://adminloyalty-sandbox.trunglocxoay.store/api/v1` |
| Custom deployment | `https://<your-domain>/api/v1` |
| Isolated HTTP test | `http://<host>:<published-admin-or-customer-port>/api/v1` |

The matching customer domains also proxy `/api/v1`. Sandbox has its own database and uses `NODE_ENV=production`; a public development seed credential cannot authenticate there. Treat sandbox writes as real sandbox records. Keep credentials and resource IDs separate between environments.

For local development, check the actual API process configuration: the admin Vite proxy targets port 3002, while `.env.example` sets `PORT_API=3000`. The Docker API listens on port 3002 internally; the production Compose file does not publish that port directly.

`/healthz`, `/readyz`, `/metrics`, and `/docs` are backend-root paths, not `/api/v1` paths. The supplied frontend proxy exposes `/api/` and `/healthz`; Swagger requires backend access or an explicitly configured proxy, plus valid authentication, including for `/docs/json`. Many route schemas are parsed in handlers with Zod and are not fully represented in generated OpenAPI.

## Authentication and permissions

| Client | Authentication | Identity and limitations |
| --- | --- | --- |
| Trusted server | `X-API-Key` | Program and scope come from the key. Optional `X-Program-Id` must match exactly. |
| Administrator | `POST /admin/login` with `{email, password}` | HttpOnly `loyaltyos_admin_session` cookie; configured role capabilities apply. `GET /admin/me` returns the program and capabilities. |
| Member | `POST /auth/login` with `{username: memberEmail, password}` and program selection | HttpOnly `loyaltyos_session` cookie and `data.sessionId`; `Authorization: Bearer <sessionId>` is an opaque session credential, not a JWT. |

Valid member Bearer authentication takes precedence over cookies, followed by admin cookie, member cookie, and API key. Avoid mixed authentication contexts. Admin sessions are configured for 8 hours, member sessions for 30 days; logout or invalidation can end them earlier.

In **Settings → Roles & permissions**, the standard Owner, Super Admin, Admin and Auditor roles are protected; the disabled **Delete role** action explains this restriction. Existing custom roles are listed separately with a named confirmation before deletion, even when they are outside the standard account-assignment hierarchy. `DELETE /admin/roles/:role` requires `permission.manage`, only accepts custom roles, and rejects roles still referenced by administrator accounts or saved approval workflows (`ADMIN_ROLE_IN_USE`). Deleting a role never deletes an account or its history.

`SERVER` keys bypass admin capability checks and belong only in trusted services. `CLIENT` keys do not create a member identity. A key cannot call `/members/me` resources by adding a program header. Some routes also require an actual administrator identity: issuance proposals and approval decisions cannot use a server key. Conversely, `POST /events` requires a `SERVER` key with an `API_KEY` actor and rejects an admin cookie.

## Provisioning API keys

Open **Admin → Settings → API access** to copy the current Program ID and API base URL, view key metadata, create a key, or confirm revocation. Program ID is the existing tenant identifier, read-only and not regenerated. `API_KEY_SALT` is internal configuration, not an API credential.

Context requires `settings.view`; metadata requires `api_key.view` or `api_key.manage`; creation and revocation require `api_key.manage`. Key permissions default to Owner only, and can be explicitly delegated in Roles & permissions. The UI defaults to `CLIENT` and 90 days; `SERVER` keys bypass administrator capabilities and must only be used in trusted backend services. Expiry accepts 1–3650 days or explicit no expiry. Copy the newly generated secret once into a secret manager; it is cleared when dismissed or when leaving Settings. Existing secrets cannot be retrieved.

All REST key management requires an actual admin session cookie, not a `SERVER` API key:

| Method | Path (relative to `/api/v1`) | Result |
| --- | --- | --- |
| GET | `/admin/settings/api-access` | Current `programId`, `environment`, `apiBasePath` under `data` |
| GET | `/admin/settings/api-keys` | Metadata only under `data.keys` |
| POST | `/admin/settings/api-keys` | `{name, scope, expiresInDays}` → `data.key` metadata and one-time `data.secret` |
| DELETE | `/admin/settings/api-keys/:id` | Soft-revoke the exact program-scoped record and return metadata |

POST defaults `expiresInDays` to 90; `null` explicitly disables expiry. Key management responses use `Cache-Control: no-store`, creation is limited to 10 requests per minute per client IP, and creation/revocation write an atomic CONFIG_CHANGE audit record without the secret or digest. Program context can also be read with a permitted `SERVER` key, but list/create/revoke cannot.

As a deployment-owner fallback, explicitly run `apps/api/prisma/manage-api-key.mjs` using the existing Prisma client and the intended deployment's database environment. The script is not a startup hook and does not execute when this documentation is viewed.

Run from the repository directory, with `DEPLOY_ENV_FILE`, `DEPLOY_COMPOSE_FILE`, and `PROGRAM_ID` set to the intended deployment's values:

```bash
docker compose --env-file "$DEPLOY_ENV_FILE" -f "$DEPLOY_COMPOSE_FILE" \
  exec api node apps/api/prisma/manage-api-key.mjs --help

docker compose --env-file "$DEPLOY_ENV_FILE" -f "$DEPLOY_COMPOSE_FILE" \
  exec api node apps/api/prisma/manage-api-key.mjs list \
  --environment sandbox --program-id "$PROGRAM_ID"

# This creates a real key only when explicitly executed by the owner.
docker compose --env-file "$DEPLOY_ENV_FILE" -f "$DEPLOY_COMPOSE_FILE" \
  exec api node apps/api/prisma/manage-api-key.mjs create \
  --environment sandbox --program-id "$PROGRAM_ID" \
  --name external-integration --scope SERVER --days 90
```

Use `--environment production` for production and `development` for a local context. The script requires `DATABASE_URL`; it does not automatically read `.env`. The environment argument must match `LOYALTYOS_ENVIRONMENT`, or the `NODE_ENV` fallback outside a configured deployment. This checks configuration consistency; the owner must still verify which database the URL selects. A running image built before the helper was added must be updated before the container command can work.

Creation requires an existing active program, an explicit `SERVER` or `CLIENT` scope, and a name. The helper generates 32 cryptographically random bytes and defaults to a 90-day lifetime. `--days` accepts 1–3650; only explicit `--no-expiry` creates a key without expiry, and cannot be combined with `--days`.

The CLI returns the new secret once as `data.key` (the REST endpoint uses `data.secret`). Store it privately in a secret manager; do not record the terminal output in CI, tickets, shared shells, or screen recordings. Save `data.id` separately. List returns metadata only, never existing credentials. New keys store only a SHA-256 digest in `ApiKey.key`. Legacy plaintext keys remain compatible until rotated, so database and backup access must still be restricted. A stored digest is never accepted as a credential.

To rotate, create and test a replacement, switch the integration, then revoke the exact previous record ID:

```bash
docker compose --env-file "$DEPLOY_ENV_FILE" -f "$DEPLOY_COMPOSE_FILE" \
  exec api node apps/api/prisma/manage-api-key.mjs revoke \
  --environment sandbox --program-id "$PROGRAM_ID" --key-id "$KEY_RECORD_ID"
```

Revocation sets `isActive=false` for that exact ID and program. It preserves metadata and does not delete other keys. If a secret is lost, issue a replacement; the helper has no credential-retrieval operation.

## Concrete integration flow

1. Verify the selected program with an admin session (`GET /admin/me`) or owner-held program metadata. Test `GET /point-types` before a write.
2. Use an authorized `SERVER` key or administrator with `member.manage` to `POST /members`. Include valid required metadata fields if configured. Save the returned `data.id`; creating email-only members does not provision password login.
3. For trusted activity, `POST /events` with a stable `Idempotency-Key`, `type`, `memberId`, and `payload`. Purchase rules use `payload.amount` as their multiplier base. Nonpurchase events require an active matching event definition and must respect its automation configuration.
4. Check `GET /members/:id/balance` and `/members/:id/transactions` with `wallet.view` or a server key. There is no generic `/earn` endpoint and no fixed award guarantee.
5. Administrators seed points directly through `/admin/credits/adjust` or `/admin/credits/adjust/bulk`, with an idempotency key and a business reason. P-credit grants require a configured batch expiry duration. The retired issuance-rule/proposal and approval-inbox routes are not registered. Member import accepts profiles/passwords only; credit/target-balance/expiry columns must use the separate Bulk Seed import.
6. For the customer's own wallet and notifications, use the member's session with `/members/me/point-wallets`, `/members/me/transactions`, `/members/me/notifications`, and `/members/me/notifications/unread-count`. `PATCH /members/me/notifications/:id` accepts `{read: true}` or `{read: false}`.

Member creation schedules onboarding issuance asynchronously. Do not automatically submit a second registration event; first inspect the configured events to avoid duplicate rewards. Direct adjustment routes are privileged ledger operations and debit the unallocated cycle bank when granting points.

## Responses, retries, and limits

Successful JSON usually uses `{data: ...}`. Lists can be arrays or a paginated object, and 204 responses have no body. `GET /members` defaults to page 1 and page size 20, max 100; member notifications default to 20, max 50; configuration/approval arrays may have no pagination at all. Check the route rather than applying one universal contract.

Errors normally use `{error: {code, message, details?}}`. Handle status and code because messages can be translated or literal. Validation generally returns 400; credentials 401; denied scope/context/capabilities 403; missing resources 404; business/concurrency conflicts 409; some balance/business conditions 422; throttling 429. Honor `Retry-After` when available.

The default limit is 1000 requests/minute per `X-API-Key`, otherwise IP. Password logins are 5/min, events 60/min, credit giving 30/min, credit exchange 10/min, reward redemption 20/min, and coalition writes 30/min. Counters are process-local in the current configuration.

Idempotency is route-specific. Events enforce a stable program/key and matching type, member, and canonical payload; changed content returns 409, and a processing lease may return `EVENT_PROCESSING` for a delayed retry. An initial member-event response contains `data.event` and earning results, while a completed replay returns the event record directly in `data` with `idempotent: true`. Financial routes commonly require keys of at least 8 characters. Member creation and generic configuration creation do not become idempotent merely because a header is supplied. Approval decisions rely on workflow decision/status guards. Some adjustment handlers can repeat secondary audit/notification effects even when the ledger transaction is deduplicated.

Persist the business request ID and payload before a write. Reconcile uncertain outcomes and reuse the original ID only on endpoints with verified retry support. Use ISO datetime values such as UTC `Z` timestamps where accepted, respect schema-specific date rules and scheduled business timezones, and treat separate reads/writes as concurrent rather than reservations.

Never expose keys, cookies, session IDs, passwords, member personal data, webhook secrets, or provider credentials in URLs, browser bundles, frontend environment variables, screenshots, shared Postman exports, or logs.

## Microsoft 365 Shifts API investigation (2026-11-30)

Teams Shifts is available through Microsoft Graph v1.0. Read schedules with `GET /teams/{teamId}/schedule/shifts`; `Schedule.Read.All` supports work/school delegated access and application access. Personal Microsoft accounts are unsupported. Creating shifts uses `POST /teams/{teamId}/schedule/shifts` and `Schedule.ReadWrite.All`. These permissions require tenant administrator consent.

Sources: [List shifts](https://learn.microsoft.com/en-us/graph/api/schedule-list-shifts?view=graph-rest-1.0), [Create shift](https://learn.microsoft.com/en-us/graph/api/schedule-post-shifts?view=graph-rest-1.0), [Permissions reference](https://learn.microsoft.com/en-us/graph/permissions-reference).

A future integration needs the company tenant, Team IDs, a separately consented Entra application credential and an explicit mapping from Graph user IDs to members. Import only published/shared shifts, follow pagination and apply an idempotent synchronization key. Scheduled shifts alone are not proof of actual attendance. No Shifts connector or automatic award has been enabled by this change.

## Rule Book V2 API changes

New reward redemptions use `POST /rewards/:id/redeem` with `payments: [{pointTypeId, amount}, ...]` and a stable `Idempotency-Key`. Cash requires the `creditValueVersionId` returned by reward detail and accepts P-credit only. A redemption links one or two immutable wallet transactions, with one saved total price and voucher value. Configure company receipt timing and credit value through Program Book before enabling the new redemption flow.

Exchange write endpoints are retired (410); GET history remains for reconciliation. Fixed configured voucher rates migrate into Collection rewards. `/admin/credits/seed/import` is a separate CSV/XLSX allocation workflow with signed per-person Seed amounts and row-level results. Member import accepts profiles only. New policy/value and award endpoints use the same account-layer permissions as the corresponding policy and badge modules.

Microsoft Shifts endpoints and least-privilege scopes above were rechecked against the official Graph v1.0 pages on 2026-11-30. Application-token callers no longer need the deprecated `MS-APP-ACTS-AS` header. Shared shifts are the published employee-visible schedule; draft shifts are not a substitute for attendance records.

### Wallet accuracy follow-up (2026-11-30)

`GET /members/me/credits/summary` includes positive HR Seed amounts in `received` and exposes gross HR removals as `adjusted`, separate from peer `sent`. Both remain scoped to the selected period. Wallet reads settle that member's overdue lots; spending independently rejects expired funds before any worker run. Redeem requires a unified price for both legacy `pointTypeId` and `payments` requests.

Integration earns for bank-governed credit types require a live cycle and sufficient bank balance, just like Seed. An existing idempotency key replays its historical result without debiting the current bank. Force expiry/reset return `POINT_EXPIRY_NOT_CONFIGURED` (409) for R-credit or a type without expiry. Cycle responses and exports include `repeatAnchorAt`, the original boundary used to retain the day/time across short months; current cycle windows are not changed by the migration. Dashboard inactive counts and details include offboarded accounts, even when `deletedAt` is set.

Cycle responses/exports also include `repeatTimezone`, captured from Program Book when creating a cycle and retained on successors. Calendar arithmetic runs in that timezone, including short months and DST; timestamps on the wire remain UTC ISO instants. Existing cycle instants/anchors are preserved when upgrading. Wallet reads and spending settle due lots; Member import no longer mutates credit balances.

For large resets, `POST /admin/credits/expire/reset` accepts `{ pointTypeId, runId?, paged: true, afterId? }` and returns `{ restored, runId, nextCursor }`. Each paged request scans up to100 source expirations, committing at most25 per transaction; use returned `runId` and `nextCursor` as `afterId` until `nextCursor` is null. The cursor must belong to the selected run/program/type. Clients that omit `paged` retain the full-run behavior with bounded transactions. Retries never restore a source expiration twice; `restored` counts only new restoration in that call. Completed parts have durable audit entries. `EXPIRATION_RESET_INTERRUPTED` (503) means retry the same run to continue; previously completed parts remain saved. A fully restored run returns restored0 rather than404.

`POST /admin/credits/expire` similarly accepts optional `paged: true` and a continuation `runId` (UUID), with `force` defaulting to false. It returns `{ expired, expiredPoints, runId, hasMore }`. Paged calls handle at most100 lots; repeat with the returned runId while hasMore is true. Continuations are scoped to the authenticated program, selected point type, and force mode; an unknown/foreign run returns EXPIRATION_RUN_NOT_FOUND (404), while a durable run with a different point type/force mode returns POINT_IDEMPOTENCY_CONFLICT (409). The Admin uses paging for both normal and forced expiry. Legacy calls and the worker retain full-backlog behavior without paging.

`credit.redeemed` notification context includes `payments` and the readable `creditBreakdown`. For multiple wallets, `amount` is the total credit price and `pointType` denotes generic credits; individual wallet amounts are carried in `payments`. Existing company-authored notification templates are preserved.

### Durable operations (2026-12-01)

For paged expiry, generate/persist a UUID `requestKey` **before** the first request. `POST /admin/credits/expire` accepts `{pointTypeId, force, paged:true, requestKey, runId?}`. Repeat the requestKey if the response is lost; a durable run is created before expiring any lots. It retains its original lot/expiry cutoff, so completed-run replays cannot expire later Seed or restored batches. `GET /admin/credits/expiry-runs?pointTypeId=...&page=1&pageSize=10` lists paginated durable and legacy runs, including expired/restored totals and whether an unfinished run is resumable. Reset accepts an explicit selected runId.

`POST /admin/credits/adjust/bulk` is now a **paged per-recipient** operation. Initial body remains `{memberIds, pointTypeId, amount, reason, expiryDays?}` with a stable Idempotency-Key; subsequent bodies can be `{batchId}` with the same key. Each request processes up to10pending recipients. Response data includes `id`, `count`/`successRows`, `failedRows`, `totalRows`, `status`, `report`, `hasMore`. HTTP202means continue; HTTP201means all recipients have a result, including PARTIAL/FAILED batches. Existing integrations must loop until hasMore=false; a single response is no longer an atomic500-person operation. Changes to the payload under the same key return409. Member-level business failures are terminal rows; transient503means Resume the same batch. Completed grants/removals, bank debit, row report and audit are committed together and do not repeat on retry.

Wallet `totalEarned` and badge/tier earning projections exclude positive EXPIRATION_RESET/REVERSAL rows. The raw persisted lifetime counter remains unchanged for historical bookkeeping. No migration rewrites balances, ledgers, counters or awards.


### Policy and Rewards update — 2026-12-02

`PUT /admin/credit-policy` accepts separate nullable integer `yearlyGiveCapP` and `yearlyGiveCapR`. Blank UI input maps to null; zero blocks Give from that wallet. The former `yearlyGiveCap` is no longer enforced or written. The company timezone is always `Asia/Ho_Chi_Minh` (UTC+7); omit `timezone` or send that exact value. Per-period and pair caps continue to apply independently.

Member credit balances retain `expiryLots` totals and add `creditBatches`: `{id, grantTransactionId, grantedAt, originalAmount, remainingAmount, expiresAt}` for available P-credit batches, ordered by expiry. Grants with identical expiry dates remain separate. Spending and ledger logic are unchanged.

Coupon APIs remain at `/admin/coupons`, `/admin/coupons/generate`, `/admin/coupons/:id/stats`, `/coupons/validate` and `/coupons/redeem`; no approval request is created. Coupon `isActive` is now persisted; inactive codes fail validation and redemption returns `COUPON_INACTIVE` (409). Reactivation retains usage/history. Coupon tools are nested in Voucher New/Edit; old UI URLs redirect to New reward and API URLs remain stable.

### Audit follow-ups, 2026-12-03

Admin ledger queries now combine department, category and inclusive absolute credit bounds (`minAmount`/`maxAmount`) with their existing date, member, wallet and direction filters. For example, `minAmount=7&maxAmount=7&direction=decrease` selects a−7 debit, not a+7 receipt. Invalid ranges return400.

`GET /admin/rewards/redemptions` provides company-wide redemption history. Both this endpoint and `/admin/rewards/:id/redemptions` support `reward`, `rewardId`, `status`, `from`, `to`, `page`, `pageSize`. `from`/`to` are ISO instants and both boundaries are inclusive. Saved financial snapshots remain historical values.

Give and allocation-table Bulk Seed clients now retain the original idempotency key and exact payload across ambiguous failures and page reloads. Reusing a key with different input remains a conflict; a fresh key represents a genuinely new operation. Completion audit for selected-group Seed is appended exactly once.

Broadcast endpoints live under `/admin/notification-broadcasts`: audience options, active member search, idempotent create, paginated history, `/:id/recipients`, and `/:id/retry-push`. Read access requires `notification.view`; create/retry requires `notification.manage`. Create accepts `title`, `body`, `audience` (`ALL`, `DEPARTMENT`, or `MEMBERS`) and optional `sendPush`, with an `Idempotency-Key`. Invalid or cross-company/inactive explicit recipients are rejected without sending. Retry uses the original notification rows; IN_APP entries are not recreated.


## Member reward history and financial audit (2026-12-03)

`GET /members/me/reward-redemptions` defaults to `view=active` (PENDING). `view=history` returns FULFILLED/CANCELLED records; optional `status=FULFILLED|CANCELLED`, `page` and `pageSize` filter/page that member's history. Neither a query member ID nor an API key grants another member's history. Saved reward name/type/value/instructions are preferred over later catalog edits. FULFILLED is displayed as Used; history offers no Use action.

`POST /rewards/:id/redeem` returns both the compatibility `transaction` and all committed `transactions`. Each transaction contains the affected `pointTypeId`, signed `amount` and `balanceAfter`. Replays return those original snapshots, including split payments; clients must not subtract the payment from a newly refreshed balance or treat the first wallet as the complete payment.

Seed, Give and Redeem write mandatory financial audits inside their wallet transaction. Give/Redeem audits contain a `balances` entry for every ledger movement, with member/type/transaction IDs and before/after values. The financial commit rolls back when its audit fails. Manual Seed retries append at most one missing recovery audit under the ledger lock and keep valid original-actor attribution; normal replays do not add audit rows.

New Give transactions store a versioned request snapshot in the first outgoing ledger row. Replaying the same key with changed common/per-recipient messages or category fields returns `POINT_IDEMPOTENCY_CONFLICT`; saved transactions remain replayable after their category is disabled. Derived ledger-key matching ignores longer unrelated request keys sharing a prefix. Legacy rows retain their existing hashes and use their saved transaction fields for comparison.


## Email login and Voucher inventory (2026-12-03)

Portal `/auth/login` keeps the wire field `username`, whose value is now the member email. Password provisioning via `/members`, `/admin/members/:id/credentials` or profile import derives the username from email. A supplied alias must equal email. Email is unique per company ignoring case; changing it synchronizes credentials and revokes old sessions. Existing passwords remain unchanged during migration.

Member import `/admin/members/bulk` accepts profiles and optional password, not credit balance/expiry fields. Use `/admin/credits/seed/import` for signed amounts and batch expiry.

Reward create/update accepts `voucherCodesEnabled` (new Voucher requires true; existing rewards keep false until enabled). `/admin/coupons` and `/admin/coupons/generate` accept `rewardId` belonging to a Voucher in the authenticated company. Creating or generating codes for an existing Voucher also enables private-code issuance in the same transaction as inventory and audit. A failed generation/audit leaves both the flag and inventory unchanged. Codes in a Voucher are private/single-use. List accepts `rewardId` or `unassigned=true`. `POST /admin/rewards/:id/coupons/attach` accepts `{couponIds}` for existing unused/unassigned company codes; it requires reward.manage and coupon.manage. Issued codes cannot be reassigned.

Voucher Redeem atomically assigns an eligible code and stores `redemption.metadata.voucherCode`. Same-key replay returns that same code and original wallet snapshots. Empty/invalid inventory returns `VOUCHER_CODES_EXHAUSTED` with no credit/stock change. Public catalog responses expose availability counts, never unassigned codes.

Own redemption responses include `voucherCoupon` with the assigned code/conditions. `POST /members/me/reward-redemptions/:id/use` accepts optional `{purchaseAmount,channel}` for required coupon conditions. Coupon redemption and reward Use share transactional locking; either path updates Coupon usage and reward Used status exactly once. Only the assigned member may use a private code, from its receipt date while active/valid. Cancelled code assignments remain historical and inactive, even after credit refund. Finance Coupon exports include rewardId and assignedRedemptionId.

Coupon validity requires `expiresAt > startsAt` when both are set. Create, generation and partial updates return HTTP 400 for reversed/equal dates; partial updates validate against the saved other boundary. Clearing expiry with `expiresAt: null` remains supported. Admin date controls use Vietnam time and show the validation message before submitting. Profile import matches existing member emails without case sensitivity.


## Unified Program Book (2026-12-04)

`GET /admin/program-book` returns `{policy, wallets, creditValue, versions}` under `point_type.view`. `PUT /admin/program-book` requires `point_type.manage` and accepts `{policy, wallets}`. `policy` retains the existing company policy fields, including default P duration and separate P/R yearly caps. `wallets` contains exactly one P and one R entry with Give/redemption switches, period cap/days, pair cap/days and maximum recipients. Only P accepts expiry options/reminder offsets. The default must belong to its allowed durations; the15-day reminder is mandatory. Company and wallet changes, canonical1:1 R destinations and audit commit atomically under the program ledger lock. Unexposed identity/integration/legacy fields are preserved. No wallet, lot, bank or historical credit-value record is rewritten by a policy save.

Legacy `/admin/credit-policy` and `/admin/point-types/:id` APIs remain compatible and coordinate P duration/default writes under the same lock. The current UI uses one Program Book save. Credit value versions still append through `/admin/credit-values`; send ISO instants after interpreting input in Vietnam time. The Customer `/credit-policy` contract is unchanged. Daily expiry/offboarding scheduling now sets `Asia/Ho_Chi_Minh` explicitly and replaces only the original UTC repeat schedule. Date-only `lastWorkingDay` fields retain their date values while validation and due-day comparisons use the company calendar.

Optional maximum Give limits (`yearlyGiveCapP/R`, `allowanceAmount`, `pairLimit`) accept `null` for no limit and integer `0` to block Give from that wallet. The pair cap accepts zero through both Program Book and the legacy point-type API. A zero period cap is enforced before reading/debiting existing quota, including carry-over; wallet responses report zero allowance while that policy is active without erasing old counters. Positive caps keep their existing enforcement. Idempotent replays of already committed Gives remain valid after a cap changes. `maximumCashCredits` is a separate upper bound per cash redemption: null disables it, zero blocks cash redemption, and positive integers cap the credits used. It replaces the earlier minimum per the newer company instruction. Migration `20261204090000_zero_pair_give_limit` relaxes only the pair-cap database check; stored values are preserved.

## Selected Give batches and colleague profiles (2026-12-04)

`POST /credits/give` accepts optional `sourceBatchId`, the opaque `creditBatches[].id` returned by `/members/me/credits`. Omit it for earliest-expiry allocation; an explicit P batch must belong to the sender and program, remain unexpired and cover the entire recipient total. It cannot draw from another batch or be used with R-credit. Batch choice is part of the idempotent request snapshot and audit metadata. Existing requests without a batch retain their original replay contract. Selected grouped batches may contain multiple lot fragments; per-recipient debits are atomic under the ledger lock. Errors: `POINT_BATCH_NOT_AVAILABLE`, `POINT_BATCH_INSUFFICIENT`, `POINT_BATCH_SELECTION_NOT_ALLOWED`.

`GET /members/directory?includeSelf=true` includes the signed-in employee; omission retains Give recipient behavior excluding self. `GET /members/directory/:id` requires a member session and returns an active, nondeleted employee from the same program with public profile fields and earned badge details only. Neither endpoint reveals balances, private metadata or credentials.

`GET /admin/year-end-awards/:id/recipients` requires `badge.view`; supports `page`, `pageSize` (max100), `search` and returns assigned employees with `unlockedAt`. Recipient search uses `GET /admin/year-end-awards/member-search?search=...` under `badge.manage` (minimum2 characters), independently of Seed permissions.

`POST /admin/year-end-awards` saves criteria and recipient configuration without assigning any badges. The UI sends `recipientScope: "ALL"` or `"SELECTED"`; the latter requires `memberIds` (1–500 active employees from this program, duplicates removed). `ALL` must omit `memberIds`. The list returns `selectedMembers` with names/emails for the saved selection. Assign separately with `POST /admin/year-end-awards/:id/assign` and `{}`. Assignment uses the saved audience, considers only employees still active, and then applies the yearly credit threshold (unless MANUAL). `ALL` means employees active when Assign is clicked. Repeated/concurrent assignment never grants the same badge twice. Creation, assignment and their audit writes are atomic.

For compatibility, older criteria-based awards without a saved scope still evaluate all active employees. Older MANUAL awards display their own recipient picker; their assignment accepts `memberIds`, or `recipientScope: "ALL"` without IDs. Configured awards reject recipient overrides at assignment. The separate shared manual-recipient panel is removed.

`DELETE /admin/year-end-awards/:id` requires `badge.manage`. Deletion hides the configuration and revokes every previously assigned badge for this award, as explicitly requested by the user. The badge definition is deactivated and its member progress/unlock/notification fields are reset; other awards, wallets and ledger entries are unchanged. A single transaction and the same advisory lock as Assign prevent new assignments after deletion. The audit retains the award name, revoked count and each recipient’s original assignment time. Repeating DELETE returns 204 without duplicating audit writes. Foreign-company IDs, ordinary badges and missing awards return 404; Auditor cannot delete. The Admin confirmation names the award and explains revocation before sending the request.

Generic badge mutation endpoints reject the reserved `yearEndAward` conditions key with 409 `YEAR_END_AWARD_USE_DEDICATED_EDITOR`. Yearly awards must be created/assigned/deleted through `/admin/year-end-awards`; ordinary badge CRUD cannot deactivate an annual award without revoking its recipients or inject unvalidated annual rules. The badge catalog links yearly rows to the dedicated page, and bookmarked generic editors redirect there. Ordinary badges retain their existing CRUD flow.

### Receipt schedules and refund decisions

`GET/POST /admin/reward-receipt-schedules` lists paginated schedules or creates an explicit cycle: `startsOn`, `repeatIntervalMonths` (0/1/3/6/12), `endsOn` for a one-time schedule or `receiptMonth` (1…interval) and `receiptDay` (1…31) for recurrence. Monthly defaults to receiptMonth 1. One-time receipt equals endsOn. The API derives firstReceiptDate; sending it together with cycle fields is rejected. Legacy firstReceiptDate-only bodies keep their old semantics. POST requires a company-scoped `requestKey`; replay returns the same schedule. `POST /:id/stop` records a mandatory reason. `GET /:id/redemptions?page=1&pageSize=10&unresolved=true` shows the affected redemptions and per-payment `refundLots`. `POST /:id/redemptions/:redemptionId/continue` keeps the original receipt; `POST /:id/redemptions/:redemptionId/cancel` refunds once, taking `reason` and `expiryOverrides: [{key, expiresOn}]`. Override keys come from the preview and are allowed only for expired/unknown-expiry P. Nonexpired P and R may not be extended. Refund dates use Vietnam day-end. Stop/Continue/refund require their respective policy/reward/wallet capabilities; all reads and mutations are company-scoped.
