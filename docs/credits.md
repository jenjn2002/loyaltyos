# Credit bank and employee wallets

## Roles and account access

Owner is the protected installation account. Create your own company roles in **Setting → Roles & permissions**; there are no built-in Super Admin/Admin/Auditor choices in the role editor or for new assignments. Every custom role starts with no access and has the same 37 current permissions to choose from. Previously hidden modules stay hidden.

The role name does not impose a tier or read-only limit. Grant the relevant capability explicitly: for example `bank.manage` for bank operations, `point_type.manage` for Program Book, and `settings.manage` for settings. Granting `permission.manage` authorizes managing custom roles, viewing company administrators, approving SSO, creating accounts, changing their roles/names/passwords and activating/deactivating them. This delegation includes existing legacy administrators, but cannot change an Owner account or access another company. Revoked permissions apply on the next request.

Existing accounts retain their previous role and access until reassigned. Their current built-in role remains visible as **Previous role** in Administrator accounts; it can be retained while changing account details/status, or replaced with a custom role. New accounts and SSO approvals require a custom role. If none exists, create and configure one first. There is no automatic migration, role deletion or activation of pending users. Employee accounts remain separate and only access the Customer portal.

Use **Edit account** to change a display name or reset the local login password. Leave both password fields empty to keep the current password. A reset requires matching confirmation and 12–200 characters from at least three of lowercase, uppercase, numbers and symbols; it revokes all sessions for that account. Microsoft SSO passwords remain managed by Microsoft. Simultaneous approvals cannot overwrite a completed decision.

The Admin interface starts in English when no language preference is saved. New administrator accounts also default to English; existing saved profile/language choices are retained. The sidebar footer shows the signed-in account name and email, including in the mobile navigation drawer.

## Bank and cycle flow

Create a bank cycle before funding. The bank holds **one total credit budget**. Choose P-credit or R-credit when seeding employee wallets; there is no P/R fund split to administer.

Cycles support manual periods or repetition every 1, 3, 6 or 12 months. `automaticFund` is the total budget added at each period's start; zero means manual funding. The scheduler closes elapsed periods, creates their successors and funds the current period once. It does not fund missed historical periods. A successor starts at the previous period's end. `repeatAnchorAt` and the saved `repeatTimezone` preserve the original company calendar day/time: 31 January at midnight in Vietnam clamps to 28 February at midnight and returns to 31 March. DST folds use the earlier instant; nonexistent local times move forward by the gap. If the first end is calculated, the start is retained as the anchor so a first short month does not become the permanent day. Existing periods/anchors remain unchanged by the timezone migration; the current company timezone is saved on their cycles. Company policy now always uses Asia/Ho_Chi_Minh (UTC+7); saved historical cycle timezones and boundaries remain unchanged. The anchor and timezone are included in exports and the timezone is shown in the cycle card; datetime inputs use the browser timezone.

Unallocated bank credits are always removed at automatic or manual close. There is no keep-balance option. Employee balances are unaffected. Cycle times cannot be edited after creation. Use Stop repeating to let the current cycle close and clear normally without creating a successor; a new cycle policy can then be configured. Manual close preserves the next scheduled start.

Funding and correction APIs accept an optional legacy `pointTypeId`; the server selects the total bank. Corrections only reduce mistakenly entered funds, cannot create a negative balance, and do not count as employee allocations. Existing separate bank balances are consolidated with append-only transfer entries; old transactions and hashes are preserved. When several legacy cycles are open, the existing P cycle is retained if present, otherwise one cycle is moved to the total bank; the remaining cycles are closed with an explanatory reason.

New integration earnings (`earn`, including purchase rules/campaigns) also draw from the governed cycle bank atomically. Missing cycles or insufficient bank funds reject the credit. Replaying an existing earn keeps its original result and never charges a later cycle, including for historical entries created before bank enforcement.

Force expiry and reset reject R-credit and any type with `expiryMode: NEVER` with `POINT_EXPIRY_NOT_CONFIGURED`; normal expiry and program-wide reset exclude those types too. Inactive dashboard counts/details include offboarded employees whose `deletedAt` is set, while active-member lists continue to exclude them.

Expiry reset commits up to 25 source expirations per transaction, with ledger locking and an audit record for each completed part. A repeated reset skips original transactions already reversed; offboarded employees remain excluded. Admin automatically requests pages of 100 source records and carries `runId`/`afterId` forward, so large resets do not depend on one long HTTP request or transaction. If interrupted, retrying resumes safely; completed parts remain committed and the translated error explains this. `restored` counts newly restored credits in that call, and a fully restored run returns zero.

The Admin Run expiry and Force expiry actions also process pages of100 lots per request, keeping one runId throughout the operation. Continuations must match the same program, selected point type and normal/force mode. Worker calls without paging still drain their full backlog. Progress is shown on the Admin page; per-lot expiry ledger and source batch identity remain intact.

```text
GET  /admin/credits/bank
POST /admin/credits/bank/cycles/open
POST /admin/credits/bank/issue
POST /admin/credits/bank/correct
POST /admin/credits/bank/cycles/:id/clear
GET  /admin/credits/bank/transactions
```

## Seeding and expiry

Only P-credit and R-credit are offered in the registry. Arbitrary point-type creation, cloning and deletion are unavailable. Existing historical definitions are retained in storage.

P-credit uses a duration selected **at seed time for each batch**. Program Book supplies its default (initially 365 days); HR can override it with an allowed duration. Super Admin configures allowed durations, initially 180 and 365 days. The expiry is the actual grant time plus the selected duration, independently for each batch. R-credit does not expire. The member wallet shows each remaining P-credit batch with its original and remaining amounts, grant time and expiry time. Different grants remain separate even if their expiry timestamps match; expiry totals grouped by date remain available for older clients. Spending uses earliest-expiry lots first, and the system includes a mandatory 15-day warning.

HR can search members by name/email, seed one member, or apply a resumable bulk adjustment to selected members. Each recipient’s bank debit, wallet change, audit and report commit together. Completed recipients remain saved; business failures are reported per recipient. Wallet spending, Give allowance use, redemption, exchange and offboarding never return funds to or consume the bank again. Give always moves existing employee credits from the sender wallet. A configured allowance is an additional period cap: the maximum sendable amount is the smaller of wallet balance and remaining cap. A blank allowance means no period cap; zero blocks giving. Period counters and historical transfers are retained when migrating the previous separate allowance policy.

```text
POST /admin/credits/adjust
POST /admin/credits/adjust/bulk
GET  /members/me/point-wallets
POST /credits/give
```

## Member import

Member import is **profile-only**: email/member ID, profile/custom fields, optional password and status. Email is the Portal login. Nonblank credit/target-balance/expiry columns are rejected; use Bulk Seed import for credit changes. An omitted profile field preserves its value; INACTIVE still offboards the member and clears wallets without refunding bank. Results and audit are recorded per row.

## Program Book and credit value

An administrator with `point_type.manage` configures a company-wide credit value in hundredths of the displayed currency, with an effective date and reason. Versions are append-only. Updating a value prompts a manual review of reward prices; completed redemptions retain their saved version and money amount. No company financial value is invented by the template or migration.

Program Book also configures the default P Seed expiry, separate optional calendar-year Give caps for P and R, optional minimum credit count for cash redemption, and redemption timing. Each calendar-year cap uses Vietnam time and counts only the sender wallet type. It is checked atomically with each Give; P use never consumes the R yearly cap and vice versa. It does not create an independent allowance currency.

Set a redemption cycle of 1/3/6/12 months, its first start date and receipt day within each cycle. Redemption stays open throughout the configured cycle. Requests submitted after a receipt day settle at the next cycle's receipt date; short cycles clamp to their last day. Until the company chooses this policy, new redemption is unavailable. The policy and announcement appear on the member Home and Collection.

```text
GET  /credit-policy
GET  /admin/credit-policy
PUT  /admin/credit-policy
POST /admin/credit-values
```

## Bulk Seed allocation tables

Member import handles profiles only. For project allocations and grants with different employee amounts, use the separate Bulk Seed table under Seed credits. CSV/XLSX columns are `email` or `memberId`, `pointType` (P/R), signed `amount`, optional `expiryDays` or `expiresAt`, and mandatory `reason`. Positive P-credit Seed requires its own expiryDays or expiresAt; no predefined duration list is required. Positive Seed draws from bank; negative Seed removes employee credits without a bank return.

The table supports up to 500 rows and reports each row separately. An invalid row changes no balances; valid rows can succeed. A stable idempotency key identifies the batch and checkpoints completed rows. Resubmitting the same request reuses its report instead of applying Seed twice. Manual selection of several members with the same amount now also checkpoints each recipient in a durable batch, using bounded HTTP pages.

```text
POST /admin/credits/seed/import
GET  /admin/credits/seed/batches/:id
```

## Collection and Redeem

All new vouchers are Collection rewards with one total credit price. The member chooses credits from P and/or R; their amounts must sum to that price and each wallet must cover its own amount. One redemption links one or two payment/ledger rows. Stock and every payment commit atomically.

Phase 1 types are voucher, physical gift, time off and cash voucher. Type storage/API can accept future extensions. Cash vouchers accept only P-credit. Their money value is the total credit price times the effective company credit value. Before confirmation, the member sees that value and sends its version ID; a changed version requires review and confirmation again. Cash minimum thresholds use total credits, not the money value.

The redemption saves its price, payments, document number, credit-value version, money value, currency, delivery instructions and receipt date. The company reviews prices manually when its credit value changes. Legacy rewards with different per-wallet prices must be assigned one common price by HR; the system does not guess one.

Redeemed rewards remain visible until the member presses Use on or after their receipt date. Used rewards leave the active list; audit and accounting history remain. There are no approval or fulfillment tasks. Actual payroll/bank settlement is external until a payout integration is configured.

```text
POST /rewards/:id/redeem
# Body: {payments:[{pointTypeId,amount},...], creditValueVersionId?}
GET  /members/me/reward-redemptions
POST /members/me/reward-redemptions/:id/use
```

Exchange is retired. New Exchange writes return 410; previously completed records remain in the ledger, exports and the member's activity history. The Legacy exchange history screen has been removed. The migration creates Collection rewards for active fixed voucher policies with valid face value/credit cost, leaving old Exchange documents and ledger entries unchanged. Variable/unconfigured rates remain historical and are not assigned an invented price.

Projects, point issuance rules, approval inbox, approval workflows and custom forms/workflows remain retired. Their historical records remain stored.

## Badges and year-end awards

Badge milestones remain available. HR can configure an annual title using yearly credits Given/received, balance at year end, or no credit criterion (manual award). Create yearly award also saves a recipient scope: all active employees or a named selection of up to 500 employees. Creation saves only; Assign on that award evaluates its saved audience and grants matching employees once. All-employees scope is resolved when Assign is clicked; offboarded/deleted employees cannot receive new assignments. Members view titles with their badge collection. Ordinary badge-event evaluation cannot auto-unlock these annual awards.

```text
GET  /admin/year-end-awards
POST /admin/year-end-awards
POST /admin/year-end-awards/:id/assign
```

CSV exports include company credit-value history and redemption reconciliation fields for the total price, individual P/R amounts, cash value/version and scheduled receipt. See [the Rule Book V2 comparison](rulebook-v2-review.md) for document sections and the decisions that override older text.

## Verification

The integration suite `product-policy.integration.test.ts` is opt-in and runs only with `PRODUCT_POLICY_DB=1` and a DATABASE_URL naming the disposable `loyaltyos-product-db` host. It checks bank isolation, expiry lots, correction limits, direct exchange, reward redemption, offboarding, repeating funding and ledger integrity. Never point this test at a deployment database.

## Bổ sung độ chính xác vận hành (2026-11-30)

- Give/Redeem không được dùng batch đã quá hạn, kể cả worker chưa chạy. Khi đọc ví, các batch quá hạn của member được xử lý trước khi trả số dư. Một lượt expiry xử lý tiếp hết các trang 500 batch; mỗi bút toán expiry trừ đúng lot nguồn.
- Offboard khóa ledger trước khi đọc member/ví và clear số dư. Seed/earn/refund mới phải kiểm tra tài khoản còn hoạt động dưới khóa, nên không để lại điểm cho tài khoản inactive.
- Reward chưa có giá chung P/R bị chặn với cả request Redeem mới (`payments`) và dạng cũ (`pointTypeId`). Reward legacy đã có cùng giá hai ví vẫn dùng được.
- Points overview: `received` bao gồm tổng Seed tăng (không trừ bù Seed giảm); `adjusted` là tổng điểm HR thu hồi trong khoảng lọc; `sent` chỉ là Give cho đồng nghiệp. Chart có dòng riêng Điểm HR thu hồi.
- Thông báo Redeem ghi tổng credit kèm số điểm từng ví; template do công ty sửa được giữ nguyên. Với nhiều ví, trường pointType biểu thị credit chung, không gán cả tổng cho P hoặc R.
- Huy hiệu milestone được lưu cùng thay đổi ví, gồm trước khi giảm số dư. Các huy hiệu legacy đủ điều kiện khi xem được lưu để không mất trạng thái sau chi tiêu. Danh hiệu cuối năm vẫn theo luồng trao riêng.

### Refresh CMS cho chương trình đã khởi tạo tài liệu

Mẫu tích hợp không tự ghi đè CMS đã publish. Công cụ dưới đây tạo manifest từ source và các revision Git có sẵn, rồi chỉ cập nhật nội dung khớp chính xác template đã commit. Các bài tự biên soạn, ảnh upload và screenshots được giữ; bài module bỏ chuyển draft, không xóa.

```sh
# Trong checkout đã cài dev dependencies (bao gồm TypeScript):
node scripts/generate-documentation-cms-manifest.mjs \
  --rulebook-v2 --baseline e275f61 --output /tmp/rulebook-v2-guides.json
# Trong API runtime có DATABASE_URL đúng môi trường và các script/scope JSON:
node scripts/refresh-documentation-cms.mjs --manifest /tmp/rulebook-v2-guides.json \
  --program-id <program-id> --dry-run
node scripts/refresh-documentation-cms.mjs --manifest /tmp/rulebook-v2-guides.json \
  --program-id <program-id> --apply
```

`--apply` ghi trong một transaction, kiểm tra lại nội dung dưới row lock và append audit cho từng thay đổi. Chạy lại không ghi trùng. Không dùng bản sao dữ liệu production để thử công cụ.

## Resumable expiry and selected-group Seed (2026-12-01)

- Admin stores an expiry request key before the first HTTP call. Reusing that key resumes the same durable run even if the first response was lost. Each run snapshots its start time, so retries cannot consume later grants or lots created by Reset. History includes old ledger-only runs, is paginated, and allows selecting an older run for Reset. Unfinished durable runs can be resumed; failure refreshes balances/history.
- Selected-group Seed handles at most10pending recipients per HTTP call (up to500per batch). Keep the same Idempotency-Key and use returned batchId for subsequent requests. A202response means processing remains;201is terminal, with COMPLETED/PARTIAL/FAILED and per-recipient results. Completed rows are not processed again. A business failure leaves that member unchanged; transient failures return503and preserve earlier results for Resume. The UI saves the original input/key before sending, displays progress/failures, and can Resume after reload.
- The lifetime earning **projection** subtracts positive EXPIRATION_RESET and REVERSAL ledger entries from historical totalEarned counters. Wallet responses, badge totals and tier qualification therefore exclude restored ownership. Historical counters, balances, ledger/hash rows and existing awards are preserved. Repeated Force/Reset cannot unlock a new earned-credit milestone; genuinely new Seed/Give receipts can.
- Migration20261201090000 adds only the expiry-run table and saved bulk-input column. It performs no financial-data backfill.


## Consolidated settings and Rewards navigation (2026-12-02)

- Program Book is the single editor for `yearlyGiveCapP`, `yearlyGiveCapR`, reward receipt schedule, optional cash maximum, policy announcement and company-wide credit value. Timezone is fixed at `Asia/Ho_Chi_Minh`; API writes cannot choose another company timezone. Program Book configures expiry reminders and wallet-specific period/pair limits, not duplicate yearly caps. A bank funding cycle controls the company budget; a reward receipt cycle controls when redeemed items become usable.
- `yearlyGiveCap` is retired from writes and enforcement. The migration adds two nullable caps. An older configured ceiling is inherited by each wallet and the old combined field is cleared; the current production policy had no combined cap configured. No wallet/bank/ledger/batch/receipt amounts are changed by this migration.
- Event setup has one embedded Trigger schedules picker/editor. A selected or newly created schedule supplies `eventType`; there is no separate Trigger event selector or Scheduled trigger block. Event reward, audience and delivery settings still belong to the Event.
- Rewards contains the catalog and redemption history. Coupon tools live in Voucher New/Edit; old Coupon URLs redirect to New reward, and the old Exchange history URL redirects to Rewards. Existing Coupon APIs, modes, bulk generation, prefixes/length, discounts, limits, channels, dates, stacking, copy, editing, statistics, exports and archive operations remain. Coupon creation/generation/use has no approval step.
- A separate `Coupon.isActive` field repairs existing UI activation controls. New and existing non-archived codes default to active, matching their previous usability. Deactivation preserves the row/usage and blocks validation/redemption; reactivation preserves its usage count. Archive still sets `deletedAt`. Exports include activation state. Historical redemption data is retained.
- Disabled legacy transfer rules remain storable without blocking unrelated policy edits; their destination must still belong to the same program. Active Give rules remain restricted to P/R→R at 1:1. An inactive historical P→P rule is never activated by saving settings.

Rule Book source mapping: credit value §5.1 (p7); reward receipt cycle/fixed day §7.1–7.2 (p9), admin timing §13 (p13); optional cash minimum §7.2 (p9); year-end appreciation awards §8 (p10), admin awards §13 (p13). `redemptionAnchorDate` is an implementation parameter used to calculate the company schedule, not a separate requested business feature. `announcement` implements the requirement to announce policy/timing changes in-app (§7.1/§13), rather than a separately specified broadcast function. The user confirmed keeping these settings in one place. Separate P/R yearly caps override the document’s earlier combined-cap wording per the user’s 2026-12-02 instruction.

## Audit follow-ups (2026-12-03)

- Customer Give saves an immutable request and idempotency key in session storage under the member and program before sending. A missing response keeps the draft locked and offers Resume; retry and reload reuse the original payload/key. Known business rejections unlock the form, and a confirmed success clears the recovery record. Another account cannot replay that member's request. The yearly-cap message refers to the selected wallet.
- Bulk Seed allocation uploads persist the original file/request and key in local storage under the verified Admin and program. Resume remains available after reload. Completed receipts stay until an explicit Start new Bulk Seed confirmation. A storage failure blocks submission rather than losing the recovery key; large files may need splitting when the browser has insufficient storage. These rules apply to allocation-table uploads as well as the existing selected-group operation.
- Turning Give off does not delete its saved transfer rules when an unrelated point setting is saved. Active transfers still follow the P/R→R at1:1 validation; inactive historical P→P rules remain inactive.
- Customer reward history returns to a valid page after Use reduces its page count. Receipt dates display in Vietnam time, matching the company schedule.
- Admin Credit ledger accepts `department`, `categoryId`, `minAmount`, `maxAmount`, member, action, direction, type and date filters together. Department matches the ledger member's current department without case sensitivity. Amount bounds are inclusive magnitudes, so7 matches both+7 and−7; direction still selects the sign. Invalid or decimal ranges are rejected.
- Rewards → Redemption history is the company-wide lookup. `GET /admin/rewards/redemptions` and the existing per-reward endpoint accept reward name/ID, status, `from`, `to`, page and pageSize. Date/time bounds are inclusive; history remains scoped to the company, including archived rewards. Exported redemption snapshots keep the existing P/R payments, cash value/version and receipt fields.
- Selected-group Seed appends one `BULK_ADJUSTMENT_COMPLETED` audit event when the final row commits, with total/success/failed rows, signed point totals, actor and batch ID. Row locking and checkpoints prevent repeated completion events during concurrent or retried requests. Per-recipient audit entries remain intact.

- Operations → Broadcasts lets an authorized Admin send a plain-text in-app message to all active employees, one department or selected employees. The recipient snapshot, inbox entries and audit event commit together. Company/key/hash replay cannot create duplicate inbox items. The Admin page saves its pending request per Admin/program and locks its content until the outcome is resolved.
- Broadcast history and recipient details are paginated; Auditor can read them but cannot send. Optional OneSignal PUSH is available only when configured, respects opt-outs at creation/retry and records per-recipient status. Queue jobs use stable IDs; a replay recovers pending queue handoffs, and explicit Retry failed push reuses failed notification rows. No existing notifications are swept or sent by deploying this feature. Migration20261203090000 adds broadcast records, nullable inbox linkage and a broadcast audit action; it does not change wallet, bank or ledger rows.


## Rule Book recheck — 2026-12-03

The source-backed checklist is `rulebook-requirements-2026-12-03.csv` (102 checkpoints). It distinguishes PDF requirements from accepted chat overrides, future integrations and company configuration values.

Manual Seed commits its audit with the wallet/bank mutation. Replaying a saved transaction does not add another audit; an older transaction with a missing audit can append one recovery record under the ledger lock without rewriting history. New Seed and current wallet views accept only P/R; legacy transactions and balances remain stored. Give and Redeem audit every affected wallet's before/after balances within their financial transaction. A split-payment replay returns the original transaction snapshots rather than today's balances.

Expiry notifications display the actual days remaining when the worker runs. The selected warning threshold is stored separately for deduplication, so a delayed 15-day notice cannot later be followed by an obsolete 30-day notice.

Customer Rewards separates active rewards from Used/Cancelled history, with member-scoped pagination and status filters. History prefers the reward metadata saved at redemption. Use still removes a reward from the active list. Redemption confirmation shows each paid wallet's balance immediately after that redemption, including replay responses. Admin dashboard calendar-day filters and redemption dates use Vietnam time.

## Members and private voucher codes — 2026-12-03

Credit policy precedes Program Book. Setting contains Roles & permissions. Members shows each P-credit grant's remaining amount, grant time and Vietnam expiry, separately from the total.

Portal password login uses the member email, case-insensitively within a company. Creating/importing password access derives the username from email; changing email synchronizes credentials and ends old sessions. Migration normalizes existing credential aliases without changing passwords. A database index enforces company/email uniqueness.

Member import now accepts profiles and optional password only. Nonblank credit, target-balance and expiry columns are rejected, including from older clients; use Bulk Seed import for allocations/corrections. Offboarding via status still clears wallets without refunding the bank. The Bulk Seed CSV includes P/R grants and a negative correction example; replace sample emails, amounts, durations and reasons before submitting.

Coupon tools are in New/Edit reward when type=Voucher. Save the voucher, then generate private single-use codes or attach existing unused unassigned codes from the same company. Generation retains prefix/length/benefit/minimum purchase/channels/validity/stacking; inventory retains copy, edit, activation, archive, usage statistics and exports. Existing voucher rewards keep manual delivery until code issuance is enabled; new Voucher rewards require it. Existing codes and their redemption history are retained.

Redeem locks the ledger, debits credits/stock and assigns one eligible unused code in the same transaction. No code means the whole redemption rolls back. Retry returns the same saved code. Codes must remain valid through the receipt date. Catalogue stock is capped by eligible unused inventory. Only the assigned member can validate/use a private code; receipt date, active/expiry, purchase/channel and usage rules apply. Use or the Coupon redemption API updates both usage and the reward's Used history atomically. Cancelling an unused redemption refunds credits, invalidates the code and never reassigns that issued code.

Rewards has Catalog and Redemption history. Coupon tools are nested inside Voucher; Legacy exchange history has no tab/route. Historical Exchange ledger/export data remains intact.

Voucher/Coupon validity and reward availability inputs use Vietnam time (UTC+7), including seconds; requests carry explicit UTC ISO timestamps so server or browser timezone cannot shift the configured time.


## Program Book hợp nhất (2026-12-04)

P/R credit policy và Program Book dùng chung trang `/credit-policy`. Các link `/point-types` và editor cũ chuyển về trang này. P có nhóm hạn được phép, hạn mặc định và nhắc15ngày; R không có form hết hạn. Hạn năm, hạn kỳ, cửa sổ theo cặp và số người mỗi lần Give đặt trong từng ví. Give vẫn trừ ví sở hữu; hạn mức không phải ví riêng. P→R và R→R cố định1:1; không còn bảng sửa tỷ lệ/đích nhận, nguồn Give, metadata JSON, mã/primary hoặc các cờ kỹ thuật của loại điểm. Dữ liệu/API lịch sử và cấu hình kỹ thuật cũ được giữ nguyên.

Lịch nhận thưởng, ngưỡng cash tối thiểu, member announcement và giá trị credit chung công ty còn một nơi cấu hình. Các mục này được yêu cầu tại Rule Book §5.1, §7.1–7.4 và §13; hạn năm P/R riêng theo quyết định chat ưu tiên cap gộp trong PDF. Bank & cycles giữ phần ngân sách/vận hành riêng. Nút Save Program Book lưu policy công ty và cả hai ví trong một transaction, có audit và rollback; chọn hạn mặc định mới cùng lúc thay danh sách hạn P được phép. Thay đổi không viết lại hạn của lô điểm đã cấp, số dư, chứng từ hoặc lịch sử.

Hạn Give tối đa theo năm, theo kỳ và theo cặp dùng cùng quy ước: **để trống = không giới hạn; nhập 0 = chặn Give** từ ví tương ứng. Hạn kỳ bằng 0 chặn cả khi kỳ cũ còn quota hoặc có carry-over; không xóa lịch sử quota. Nếu một hạn khác vẫn được cấu hình thì hạn đó vẫn áp dụng. Ngưỡng cash tối thiểu là giới hạn dưới: để trống để bỏ ngưỡng, hoặc nhập số nguyên từ 1 trở lên. Quy ước này không thay đổi số dư, tồn kho, số người nhận tối đa hay thời lượng bắt buộc.

Customer Home không còn Recent recognition; hoạt động Give vẫn xem tại Points → Activity. Activity không còn mục Legacy exchange history và không gọi API lịch sử Exchange cũ. Rewards hiển thị trực tiếp Phần thưởng đã đổi gần đầu trang, gồm Đang dùng và Lịch sử (đã dùng/đã hủy), bộ lọc trạng thái và phân trang; thời điểm đổi/dùng/hủy hiển thị theo giờ Việt Nam. Từng lô P-credit hiển thị theo hàng ngang: điểm còn lại, số cấp ban đầu, ngày/giờ hết hạn và thời điểm cấp. Ngày hết hạn dùng chữ thuần, không có khung màu. Phần điểm còn lại giữ số nổi bật, thanh tỷ lệ và số cấp ban đầu. Sidebar Admin đặt Seed credits trước Members; nhóm Reports & audit đổi thành Audit.

Giá trị credit có phiên bản riêng và giờ hiệu lực Việt Nam. Các trường thời gian lọc Redeem cũng dùng giờ Việt Nam. Lịch offboard dùng ngày Việt Nam và chạy hằng ngày lúc02:00 Việt Nam; clear điểm không hoàn bank. Sau Redeem, nút xem phần thưởng mở nhóm Active đang chứa voucher mới.

Seed P-credit để trống hạn sử dụng sẽ dùng mặc định trong Program Book, không tạo điểm vô thời hạn; R-credit không hết hạn. Form Event cũng dùng hạn mặc định lúc lưu nếu chưa chọn hạn riêng, rồi lưu thời lượng đó vào Event. Có thể bỏ chọn một trigger schedule bằng nút Unselect schedule. Reward dùng wording Voucher value; ảnh chọn từ thiết bị (PNG/JPG/WebP/GIF, tối đa 5 MB), được giải mã và thu gọn thành ảnh raster tối đa 960 px để lưu cùng reward. URL ảnh cũ vẫn xem được; có xem trước và xóa ảnh. Các form Reward, Seed, bank/cycle, Program Book và Bulk Seed hiển thị lý do cụ thể bên cạnh nút bị khóa.

Give P-credit có chọn lô: mặc định tự trừ lô hết hạn sớm nhất và xem trước các lô dự kiến; chọn lô cụ thể thì chỉ trừ trong lô đó, kể cả khi có nhiều mảnh lot hoặc nhiều người nhận. Backend kiểm tra chủ ví, công ty, loại P, hạn dùng và tổng điểm. Retry giữ nguyên lựa chọn lô, trả kết quả đã lưu dù lô đã hết điểm/hết hạn; đổi lô trên cùng khóa bị từ chối. Give vẫn P→R 1:1, dùng số dư và hạn mức, không trừ bank lần nữa. Redeem tiếp tục theo thứ tự hết hạn sớm nhất.

Customer có tab Đồng nghiệp (Colleagues), danh sách phân trang/tìm kiếm nhân sự ACTIVE, gồm bản thân. Hồ sơ hiển thị tên, email, phòng ban, ảnh, ngày gia nhập và badges đã được trao; dữ liệu giới hạn trong công ty, không trả metadata riêng hoặc thông tin đăng nhập. Rewards ghi rõ Redeemed at cạnh thời điểm đổi thưởng.

Year-end awards có View recipients và tự mở lịch sử sau Evaluate/Assign, gồm nhân sự, email, phòng ban, thời điểm trao theo giờ Việt Nam, tìm kiếm và phân trang. Form Create yearly award gộp chọn người nhận: toàn bộ nhân viên đang hoạt động hoặc một/nhiều người cụ thể. Tạo chỉ lưu cấu hình, bấm Assign trên từng award để trao; tiêu chí điểm vẫn áp dụng trong nhóm đã lưu. Bỏ panel chọn người nhận dùng chung. Award MANUAL cũ có bộ chọn riêng ngay trong award để tiếp tục sử dụng. Xem lịch sử cần badge.view; tìm/trao thủ công cần badge.manage, không còn phụ thuộc wallet.adjust. Báo cáo ánh xạ quyền và mặc định vai trò nằm trong roles-permissions-review-2026-12-04.csv; quyền của Auditor vẫn chỉ đọc và các mô-đun đã bỏ vẫn bị chặn.

Year-end awards có nút Delete trong từng award, chỉ dành cho người có badge.manage. Theo lựa chọn của người dùng ngày 2026-12-04, xóa đồng thời thu hồi toàn bộ huy hiệu đã trao của award đó; cửa sổ xác nhận ghi rõ tên và tác động. Cấu hình được ngừng hoạt động, tiến độ/thời điểm mở khóa huy hiệu được xóa, còn audit giữ danh sách người từng nhận và thời điểm trao để đối soát. Các award khác và số dư điểm không đổi.

View recipients của Year-end awards mở popup dùng cùng kiểu Dialog với View issuance status của Event. Popup có tên award, danh sách người nhận, tìm kiếm và phân trang; tự mở sau Assign/Evaluate thành công. Đóng bằng nút X, Escape hoặc bấm bên ngoài; mở lại bắt đầu từ trang đầu và bộ lọc trống.

Rà soát Year-end awards 2026-12-04: chặn tạo/sửa/xóa annual rules qua CRUD Badges chung; trang Badges và đường dẫn editor cũ đưa về trang yearly awards để giữ đúng luồng xác nhận/thu hồi. Trạng thái popup người nhận được quản lý chung: nếu Assign trả kết quả khi đang xem award khác, chỉ một popup kết quả được mở. Ô tìm kiếm lịch sử giới hạn 120 ký tự theo API.

## Admin page sections

Pages with several independent functions use tabs. Panels stay mounted when switching tabs, preserving unsaved fields and selected CSV files. Permission-limited functions keep their existing access checks and do not get a visible tab when unavailable. Existing hash links select the corresponding tab. Tabs support keyboard arrows and wrap on small screens.

| Page | Tabs |
| --- | --- |
| Setting | Company branding; Microsoft sign-in; API access |
| Program Book | P-credit; R-credit; Reward receipt and cash policy; Company credit value |
| Bank & cycles | Create cycle; Bank balance and funding; Cycle history |
| Seed credits | Manual Seed; CSV import |
| Member details | Profile; Portal access; Wallets and expiry; Transaction history |
| Year-end awards | Create award; Award list |
| Notification templates | Create / edit; Templates; Preview after selecting a saved template |
| Broadcasts | Create broadcast; Broadcast history; Recipients for a selected broadcast |
| Voucher codes in Rewards | Generate codes; Code inventory; Add existing codes |

Program Book saves P/R and reward policy together; the credit value tab uses its own Add credit value version action. Tabs with invalid policy fields are marked for review. Notification Edit/Preview actions open the matching tab automatically; newly created yearly awards open in the award list for assignment.


## Company policy revision: per-batch expiry, date-only forms and cash maximum

- P-credit manual Seed and selected-member Bulk Seed offer a specific date or 1 month, a quarter (3 months), half-year (6 months), or 1 year from the Seed date. Duration presets use calendar months, clamping to the last day of a shorter month (for example, January 31 + 1 month = February 28/29), and show the calculated date before submission. The selected batch expires at 23:59:59.999 in Vietnam time (UTC+7); today is allowed until the end of the day, past dates are rejected. Both forms send `expiresAt` and preserve that exact date when a Bulk Seed is resumed. CSV additions still accept a positive expiry duration (1–36600 days) or an explicit `expiresAt`. Arbitrary durations do not need registering in Program Book. R does not expire; removals do not need expiry. Events set the duration used for their own P batches. Existing automatic integrations and stored legacy default settings remain compatible; already issued batch dates are unchanged.
- Program Book no longer displays allowed P durations or a default duration. Additional reminders and the mandatory 15-day warning remain.
- The company explicitly replaced the cash minimum with `maximumCashCredits`, an upper bound per cash redemption. Blank/null means no maximum; zero blocks cash redemption. This applies to P-credit cash rewards only. Migration `20261222090000_cash_redemption_maximum` preserves the previously configured numeric value under the renamed field; completed redemption amounts and value snapshots are unchanged. The original PDF actually says **minimum** (§7.2 p9, §13 p13, §16 p15); the maximum is a newer chat policy override.
- Date-only operational forms use Vietnam day start (00:00:00) and day end (23:59:59.999). Recurring bank periods retain adjacent, exclusive midnight boundaries internally, so the displayed final day ends before the next cycle begins. Audit/transaction timestamps and dashboard range filters retain precise times.
- Credit value versions may be inserted before a scheduled later version. The same exact effective instant cannot be duplicated; values are selected by the latest effective instant at the time of redemption, and committed cash snapshots remain immutable. New Admin entries take effect at the start of the selected Vietnam day.
- Receipt-cycle calculation is unchanged pending a company decision. The PDF requires redemption open throughout a monthly/quarterly/semiannual/annual cycle and one fixed receipt day (§7.1–7.2 p9, §13 p13). It does not prescribe an initial anchor date, day-index representation, how late-cycle requests roll over, or using the Use button as a payout mechanism. The current anchor and 1-based day offset are implementation choices, not verbatim document requirements.


### Credit value history status and pages

Program Book shows 10 credit value versions per page, newest effective date first, with Previous/Next controls and total count. `GET /admin/program-book` accepts `versionsPage` and `versionsPageSize` (default 10, maximum 100) and returns `versionsPagination`. Status is calculated using the server clock and the actual current version across the whole company history: Scheduled before its effective instant, Currently active for the latest effective version, Ended for superseded versions. It remains correct if the current version is not on the displayed page. The Admin refreshes every minute and on window focus; changing pages keeps unsaved policy and credit-value form inputs.

## Reward receipt schedules and stopped-schedule decisions

Program Book uses **Redemption starts on**, a cycle selector (**Does not repeat / Monthly / Quarterly / Semiannually / Annually**) and a receipt rule. For one-time schedules, select **Redemption ends on**; that date is automatically the receipt date. Repeating schedules calculate the end of each period, hide the manual end field, and use **Month within each cycle** (Month 1…3/6/12) plus **Receipt day of month**. Monthly schedules hide the month selector and use Month 1. Month 1 means the calendar month containing the cycle start; days before the start cannot be selected in the first month.

The preview shows period start, inclusive end and one receipt date per period. Start 1 January + Quarterly + Month 3/day 25 gives 1 January–31 March → 25 March, 1 April–30 June → 25 June, and 1 July–30 September → 25 September. This is once per quarter, not monthly within the quarter. Cycles are anchored to the chosen start rather than forced to calendar quarters. For example starting 1 February makes the first quarter February–April. Short months clamp the requested day while preserving it for later months; a day-31 monthly rule resumes day 31 after February. Redemption is blocked before the selected Vietnam start day. A one-time schedule remains open through its end day; late requests in a repeating period settle on the next period's receipt date.

Migration `20261225100000_receipt_cycle_boundaries` adds nullable cycle fields without inferring or rewriting old schedules. Existing first-date schedules retain their original behavior, receipt promises and refund links. Stop an old schedule and create a new one to use explicit boundaries. Legacy API create bodies remain compatible; new UI bodies use the explicit cycle fields.

Only one active company schedule is allowed. Create uses a scoped request key and ledger lock; retries cannot create another schedule. A schedule cannot be edited: stop it and create a replacement. The migration converts an existing configured legacy policy into an active schedule and links existing dated redemptions without modifying their receipt dates, amounts, balances, stock or payment/value snapshots. Legacy policy fields are retained for compatible clients where no schedule exists. Bank cycles are independent.

**Stop schedule** requires a reason and `point_type.manage`. It blocks new redemptions until a new schedule exists. Unused rewards belonging to the stopped schedule are held for an Admin decision, including already-due rewards not yet marked Used. Used rewards remain unchanged. Creating a replacement schedule never releases held rewards from an earlier stopped schedule.

Select **Review redemptions** to see a paginated list (10 per page). The default filter shows decisions still pending; uncheck it to inspect Continued, Used and Cancelled records. The list shows employee, reward, credits, original receipt date and decision. Policy viewing needs `point_type.view`, redemption viewing `reward.view`; **Continue reward payment** requires `reward.manage`. Continue preserves the promised receipt date and unlocks Use when that date arrives. It does not disburse cash or ship a gift.

**Cancel and refund** requires both `reward.manage` and `wallet.adjust`, plus a reason. The confirmation previews each original wallet/batch allocation. It refunds the original payment amounts to P/R, with no bank movement. Unexpired P keeps the exact original expiry instant; expired P (or a legacy P payment with unknown expiry) requires a new expiry date per affected batch. New dates expire at 23:59:59.999 Vietnam time. R has no expiry. Refunds are recorded as reversal transactions and corresponding lots linked to the original payment; existing original grant records are not extended or rewritten. Reversals do not count as newly earned credits. Available stock is restored once; issued coupon codes stay assigned, become inactive and cannot be reissued. Used redemptions cannot be cancelled.

Stop, Continue, Use and refund serialize under the company ledger lock. Cancellation, restored lots, stock/code updates and audit commit together. Retries and simultaneous cancellation requests cannot issue a second refund; Use racing with cancellation yields only one committed outcome. Offboarded/inactive members are not silently reactivated or funded by refunds. Receipt-schedule history and decisions remain available; the redemption export adds schedule ID, decision/actor/time, cancellation reason and refund batch details while keeping earlier columns.

These stop/refund choices and the fresh expiry for already-expired P are explicit company chat additions. The original Rule Book describes redemption as final at confirmation; this is an Admin correction exception, not a restored approval workflow.
