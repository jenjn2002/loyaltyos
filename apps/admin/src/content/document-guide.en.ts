import type { AdminGuideTopic } from "./document-guide";

type EnglishTopic = Pick<AdminGuideTopic, "title" | "group" | "purpose" | "steps" | "result" | "notes"> &
  Partial<Pick<AdminGuideTopic, "prerequisites" | "scenarios">>;

export const adminGuideEnglish: Record<AdminGuideTopic["id"], EnglishTopic> = {
  dashboard: {
    title: "Dashboard and custom dashboards", group: "Overview and administration",
    purpose: "Review operational metrics and add built-in widgets to your personal dashboard; it does not support arbitrary queries or charts.",
    steps: ["Open Dashboard, select a date range, and open a card to see paginated details.", "Select Customize dashboard; choose a Metric in the inline builder and enter an optional Title.", "Select Add widget to save it automatically; use the remove icon on a card to delete a widget.", "Drag cards or use the arrow buttons to reorder them; the layout is saved to your account."],
    result: "The layout is saved to the Admin account and follows it across devices. Widgets do not replace the Ledger or detailed reports.",
    notes: ["Dashboard contents may vary by data and permissions.", "If a total looks unexpected, check the metric definition, date range, point type, and transaction status."],
  },
  "roles-permissions": {
    title: "Roles & permissions", group: "Overview and administration",
    purpose: "Create custom admin roles and assign permissions by feature so each administrator has only the access needed for their work.",
    prerequisites: "You need permission-management access. Admin sign-in access and feature-level capabilities are checked separately.",
    steps: ["Open Roles & permissions and select a role to inspect or edit.", "Create a role with a name that describes its responsibility, such as Campaign approver.", "Enable individual capabilities or use Select all/Clear all for a group or the entire role; review the result before saving.", "Save the role, assign it to the appropriate admin account, and verify access with a least-privileged account."],
    result: "Menus and actions are controlled by the role's capabilities. Changes may apply immediately or after the session is refreshed.",
    notes: ["Grant only the minimum access required; manage permissions usually allow data changes.", "Do not remove or downgrade the last administrator before confirming another administrator can manage the system."],
  },
  members: {
    title: "Members and member profiles", group: "Members and data",
    purpose: "Find members, review profiles and status, inspect wallets and history, and use custom fields to store segmentation data.",
    steps: ["Search by name, email, or member ID; use filters to narrow the list.", "Open a member profile to review personal details, custom fields, wallets, and transactions.", "Select Edit to change permitted fields, save, and review history if needed.", "To stop an account, use Deactivate according to your internal process. Use Delete only after reviewing its consequences."],
    result: "Profile changes are saved. Depending on the action, administrative changes may appear in Logs or the Ledger.",
    notes: ["Deactivation preserves history but clears the current balance; reactivation does not restore the cleared balance.", "Deletion removes the active member and clears wallet balances, while existing transaction history remains.", "Email is not guaranteed to be unique at the data layer. Use memberId to identify a specific record."],
  },
  "member-fields": {
    title: "Member fields", group: "Members and data",
    purpose: "Create additional member attributes such as birth date, department, or an internal code. Supported fields can be used in segments and events.",
    steps: ["Open Member fields and create a field with a display name, stable key, and suitable data type.", "Set whether the field is required and configure type-specific options.", "Save it, then populate it in member profiles or import files.", "Use the field in Rule Builder or an event if that data type is supported."],
    result: "The new field appears on screens designed to use custom member fields.",
    notes: ["Use the Date type for dates used by filters or triggers; do not store dates as arbitrary text.", "Changing a key after data exists can break conditions that rely on it. Prefer creating a new key."],
  },
  "member-import": {
    title: "Import or bulk-update members", group: "Members and data",
    purpose: "Create members or update profiles and balances from a file, while choosing which fields should be imported.",
    prerequisites: "Prepare a CSV, XLSX, or JSON file with clear headers. Back up important data before a large update.",
    steps: ["Open Member import and download the sample file or select your data file.", "Choose the fields to import. Mandatory fields are selected by default and cannot be deselected.", "Review header detection, column mapping, date/point formats, and create-versus-update mode.", "Editable import preview lets you edit the parsed file contents; it is not a dry run or validation step.", "Select Import members only when ready to write data; the action commits immediately. Review its success/failure summary and spot-check several member records."],
    result: "Email is required to create a member; memberId can identify a record for updates. Unselected fields are not written from the file.",
    notes: ["balance_CODE columns set the target balance; point_CODE columns add or subtract transactions. Do not interchange these conventions.", "If status is omitted, the import normally does not request a status change. Fix missing headers or unknown point types before rerunning.", "Point imports can change real balances. Start with a small group and reconcile the Ledger before a large import."],
  },
  "point-types": {
    title: "Point type registry and expiry", group: "Points, wallets, and ledger",
    purpose: "Define point types, customer visibility, and permitted operations such as issuance, transfers, reward redemption, exchange, expiry, and bank usage.",
    steps: ["Open Point type registry and select a type to edit, or create a new one.", "Set its name, code, unit, and status; configure customer visibility.", "Choose the expiry policy and permitted transfer or redemption operations.", "If transfers are allowed, configure the explicit source-to-destination matrix, conversion ratio, and limits.", "Save, then verify the type in a campaign, wallet adjustment, or customer portal as appropriate."],
    result: "Point types underpin balances, transactions, and issuance. A transfer destination is unavailable unless explicitly configured.",
    notes: ["AFTER_DAYS is measured from point-type creation, not from each grant; FIXED_DATE uses one shared date; PER_GRANT sets expiry per grant; NEVER has no expiry.", "New grants may be invalid if the configured expiry date has already passed.", "Review the impact on existing balances before changing an expiry policy."],
  },
  "wallet-adjustments": {
    title: "Wallet adjustments", group: "Points, wallets, and ledger",
    purpose: "Adjust a member's points with a reason to correct an error or record an authorized administrative action.",
    prerequisites: "You need wallet-management permission. Verify the member and point type before confirming.",
    steps: ["Open Wallet adjustments, find the member, and select the correct point type.", "Choose Add or Remove, enter a whole-point amount, and provide a clear reason.", "Review the confirmation. Add may require available bank value; Remove returns points to the admin bank according to the current rules.", "Confirm, then search the Ledger by member, actor, or date."],
    result: "The member balance and Ledger are updated with the reason recorded as an administrative transaction.",
    notes: ["Do not use an adjustment instead of a campaign when audience, event, claim, or campaign reporting is required.", "Check the sign and point type carefully; an adjustment can immediately affect spendable points."],
  },
  "issuance-rules": {
    title: "Point issuance", group: "Points, wallets, and ledger",
    purpose: "This is a guide and entry point for issuance configuration. Events define when something happens; campaigns define the audience, points, and approval policy.",
    steps: ["Open Point issuance to distinguish standing campaigns for regular occasions from Approval required campaigns for exceptions.", "Select Open campaign builder to configure audience, event/trigger, point type, award, claim/auto mode, and budget.", "If you need a new event, open Configure event definitions, create its occurrence, then select it in the campaign.", "For an exceptional campaign, select Approval required, add a justification, and submit it. Save or activate standing campaigns through their normal flow."],
    result: "This page does not create an independent issuance rule; automation is configured through Event definition + Campaign.",
    notes: ["Campaign approval covers the configuration, audience, schedule, and budget. It is different from a one-member grant proposal.", "Draft and pending-approval campaigns do not issue points."],
  },
  "banks-cycles": {
    title: "Banks and bank cycles", group: "Points, wallets, and ledger",
    purpose: "Manage the central point bank, funding transactions, and allocation windows. Choose whether to retain or clear the remaining bank balance when a cycle closes.",
    steps: ["Select a point type and review its current bank balance.", "Open a cycle before funding the bank; enter start and end times including hours, minutes and seconds, a note, and the bank clearing option.", "Fund the bank with an amount and reason, then monitor opening value, transactions, and allocation. Cycle times can be edited to a future time.", "When closing the cycle, provide a closing reason and confirm the responsible administrator.", "Open the cycle details to review its transactions and closing balance; the remaining bank balance is retained or cleared according to the cycle setting."],
    result: "A closed cycle records its actor, timestamps, reason, and transaction history. Allocated is net of qualifying returns or refunds.",
    notes: ["Wallet removals and project returns may return points to the bank/cycle depending on transaction type.", "Use net allocated, not gross issuance, when reconciling a cycle.", "Bank funding is a bank transaction, not a member-wallet transaction."],
  },
  ledger: {
    title: "Ledger and bank funding history", group: "Points, wallets, and ledger",
    purpose: "Reconcile point transactions and central funding: who acted, which member was affected, the source/reason, and the resulting balance.",
    steps: ["Open Ledger and choose the transaction group or bank-funding filter.", "Filter by date, actor/action, member/email, point type, or cycle.", "Review actor, action type, target member, source, reason, amount, resulting balance, and timestamp.", "Open a row for business metadata. Use Data export if you need a report file."],
    result: "The Ledger explains point movements. Logs focus on in-app actions and audit payloads.",
    notes: ["Member email helps identify a recipient, but also verify memberId if emails may be duplicated.", "A bank-funding row without a target member is a central-fund transaction, not necessarily missing member data."],
  },
  segments: {
    title: "Segments: group members", group: "Segmentation and achievements",
    purpose: "Build a dynamic group from member conditions or a static group selected by an administrator. Campaigns and tiers can use segments where supported.",
    steps: ["Open Segments and choose a dynamic or static segment.", "For a dynamic segment, add supported member, balance, or event conditions and choose AND or OR logic.", "Review the estimated member count, save, and inspect the matching member list.", "For a static segment, search and select members individually or select all matching results, then save."],
    result: "Dynamic membership is recalculated from data; static membership retains the selected member list.",
    notes: ["Check timezone, date, and data type when using date conditions.", "Review the member list before attaching a segment to a point-issuing campaign."],
  },
  "recognition-categories": {
    title: "Recognition categories", group: "Segmentation and achievements",
    purpose: "Manage the categories members can choose when sending recognition, giving point transfers useful context for reporting.",
    steps: ["Open Recognition categories under Automation & governance.", "Create a category name and label, and activate it if members should be able to select it.", "Save and verify it in Give Recognition in the customer portal."],
    result: "Active categories appear in recognition. Inactive categories should not be used for new transfers.",
    notes: ["A category classifies the reason; it does not change transfer permissions or conversion rates.", "Use clear labels so members and reviewers interpret the category consistently."],
  },
  "tiers-badges": {
    title: "Tiers and Badges", group: "Segmentation and achievements",
    purpose: "Tiers represent levels based on one or more point thresholds; badges represent separate achievements or conditions.",
    steps: ["For a tier, set its name, color, order, and one or more thresholds by point type.", "Choose AND when all requirements must be met, or OR when meeting any one requirement is sufficient.", "For a badge, open Badges, create a badge, add a description/image and conditions, and choose AND/OR logic.", "Save and check the customer view with a member who should qualify and one who should not."],
    result: "Customers see their tier and progress based on configured requirements. Eligible badges are automatic unless set up for manual award.",
    notes: ["A badge is not a reward or point grant unless that benefit is configured separately.", "Verify point units and AND/OR logic before activation."],
  },
  events: {
    title: "Event definitions", group: "Automation, campaigns, and approvals",
    purpose: "Define when an event occurs so campaigns can run automatically, for example on registration, a member date, a fixed date, check-in, manual run, or an integration event.",
    steps: ["Create an event with a unique key, display name, and occurrence type.", "For an annual member date, select a Date custom field or account creation date, then set timezone and any special-date rules.", "For a fixed date, choose a one-time or annual occurrence. For check-in, manual, or external events, review the trigger behavior.", "Save as inactive while checking the configuration; activate only when it is ready.", "Select the active event in a campaign and monitor its issuance status."],
    result: "An active event can trigger linked campaigns. Scheduled events are checked periodically; registration is emitted during member creation; external events must be reported by an integration.",
    notes: ["Creating an external event name does not emit that event by itself.", "Manual is a one-time administrator-triggered run, not a customer check-in button or an integration.", "Inactive events should not be expected to issue campaign rewards."],
  },
  campaigns: {
    title: "Campaigns: automatic issuance or member claim", group: "Automation, campaigns, and approvals",
    purpose: "Create a reward program based on an audience, event, and point type. Campaigns can be standing/default or require approval.",
    steps: ["Select Create campaign. On Occasion, enter the name, choose a trigger event, and select the Standing or Approval required policy; the approval policy requires justification.", "On Recipients, choose the audience/segment.", "On Reward, select the point type and award amount, then choose AUTO issuance or CLAIM by the member; configure usage limits as needed.", "On Schedule, choose automatic execution or a specific date and set the schedule.", "On Review, select Calculate Estimate and recalculate after changing the audience or award. Save as Draft or Submit for approval; create a Standing campaign and activate it from the list when ready.", "Monitor issuance status and member rows; select Refresh for the latest status."],
    result: "AUTO credits the wallet when the event runs; CLAIM creates a pending reward. Approval-required campaigns only run after approval and activation through their configured flow.",
    notes: ["Run campaign now performs issuance or creates claims; it is not a preview. Verify the audience, amount, and status before using it.", "Editing an approved campaign may require approval again.", "Impact estimates depend on the current audience and per-member/budget limits; recalculate after changing settings.", "Do not confuse a blank unlimited budget with a zero-point budget."],
  },
  "workflows-approvals": {
    title: "Workflows and Approval inbox", group: "Automation, campaigns, and approvals",
    purpose: "Workflows route supported requests to user or role approvers. The inbox is where assigned approval requests are processed.",
    steps: ["In Workflows, choose an action key supported by the application and activate the workflow.", "Add approval layers, assign approver users or roles, and configure ANY, ALL, or COUNT rules.", "Save. Only new requests use the currently active workflow.", "In Approval inbox, open a request and review its details and related data. Only the current layer's assignee can decide.", "Approve to proceed, or Reject with a comment; review History after submission."],
    result: "Requests continue through their configured layers or finish as approved/rejected. A requester cannot approve their own request.",
    notes: ["Not every CRUD action has approval; only actions connected to an approval handler create requests.", "Requests keep the workflow/assignee snapshot from submission. Editing a workflow does not reassign an existing request.", "Only an active workflow applies to new requests."],
  },
  "approval-inbox": {
    title: "Approval inbox: review and track requests", group: "Automation, campaigns, and approvals",
    purpose: "Review requests assigned to you at the current approval layer, make a decision, and inspect the approval history.",
    steps: ["Open Approval inbox or select the approval notification you need to handle.", "Open the request and review its action/subject, requester, justification, and details.", "Select Approve to proceed or complete the workflow, or Reject and provide a reason.", "Open History to review each approval step and decision maker."],
    result: "The unread notification badge changes when notifications are marked read. The business request changes only after a decision is successfully submitted.",
    notes: ["Opening a notification does not approve the request.", "Only the approver assigned to the current layer can act; self-approval is not allowed."],
  },
  projects: {
    title: "Group projects: planning, escrow, and awards", group: "Automation, campaigns, and approvals",
    purpose: "A PM proposes a project budget by point type. After plan approval, they invite members, confirm completion, and request point awards for approval.",
    steps: ["Create a project plan with its details, custom fields, and requested budget for each point type.", "Save as Draft or Submit for approval. Address comments/rejection, edit the plan, and resubmit if needed.", "After plan approval, activate the project and invite/enroll members. Members accept invitations when required.", "The PM confirms completion when the real-world work is finished; no in-app task list or checklist is required.", "Enter member awards as amounts or percentages for each point type. Distribution descriptions and evidence, if provided, are private administrative records and are not shown to members.", "Submit the award request for approval. Once approved, points are issued from project escrow; closing the project returns the remaining escrow to the bank."],
    result: "Plan approval reserves budget in escrow. Award approval issues from escrow, so it does not debit the bank a second time. A rejected request can be revised and resubmitted.",
    notes: ["Budget, distribution descriptions, and evidence are restricted to admins/PMs with the relevant access; do not share financial screenshots with members.", "The PM confirms completion based on the work; the application does not require task tracking.", "Percentages use the approved budget; point amounts must be valid whole numbers and not exceed available escrow."],
  },
  rewards: {
    title: "Rewards and redemption history", group: "Campaigns, rewards, and exchange",
    purpose: "Create the rewards catalog, set prices by point type, manage stock/eligibility, and review redemption and fulfillment records.",
    steps: ["Create a reward with a name, description, image, category, status, and active dates.", "Set the price for each accepted point type; configure stock or leave it blank if the form defines blank as unlimited.", "Optionally restrict by tier, then check the customer view with members who do and do not qualify.", "Open redemption history to find a member by name/email and review or update fulfillment status."],
    result: "A customer can redeem an active reward when eligible, in stock if limited, and holding enough points.",
    notes: ["Redemption deducts points; fulfillment/delivery may need to be handled separately and may not integrate with an external system.", "Do not enter stock 0 if you intend to make inventory unlimited."],
  },
  coupons: {
    title: "Coupons and batch code generation", group: "Campaigns, rewards, and exchange",
    purpose: "Create and manage batches of coupon codes with a prefix, quantity, and supported usage/display rules.",
    steps: ["Open Coupons or Generate batch.", "Enter the name/prefix, number of codes, limits, and validity dates supported by the form.", "Review the preview and code count before creating the batch.", "Open the batch to inspect status and use the available export actions."],
    result: "Codes are created and managed inside LoyaltyOS. This guide does not assume an external checkout or purchase integration.",
    notes: ["Treat code files as sensitive and share them only with authorized recipients.", "Check start/end dates to prevent codes from being used outside the intended period."],
  },
  exchange: {
    title: "Exchange vouchers", group: "Campaigns, rewards, and exchange",
    purpose: "Manage versioned point-exchange rates and member requests through pending, approved, completed, rejected, or cancelled states.",
    steps: ["Configure a new exchange rate, choose a specific expiry date or No expiry, and either disable the cumulative limit or set its rolling window. Each saved rate is versioned.", "Open request history, filter by status, and inspect the member, point amount, and rate snapshot.", "If the request has a POINT_EXCHANGE workflow, decide it in Approval inbox using its configured steps and approvers. When the external process is actually complete, select Complete and enter its completion reference.", "Verify the final status and related Ledger/notification records."],
    result: "Each request preserves the exchange-rate snapshot from submission. Rejected or cancelled requests can be refunded through the configured flow.",
    notes: ["An exchange voucher is an internal accounting record; it does not prove that an external payment or transfer occurred.", "Do not complete a request until the actual business process is confirmed and the required reference is available."],
  },
  logs: {
    title: "Logs and audit trail", group: "Reporting and notifications",
    purpose: "Find who performed an action, which feature/action was involved, the actor type, timestamp, and any recorded payload details.",
    steps: ["Open Logs and filter by text, actor, action, actor type, feature, and date range.", "Open a record to inspect its payload; use member, project, or campaign IDs to trace related work.", "For a file, open Data export and choose the audit/log dataset if your role allows it.", "Compare Logs (application actions), Ledger (point changes), and Approval history (decisions)."],
    result: "These sources answer different questions: which action ran, how points changed, and who approved it.",
    notes: ["Not every failed request creates an audit record; check server logs if a transaction did not commit.", "Payloads may contain business data; share only the information needed."],
  },
  "data-export": {
    title: "Data export", group: "Reporting and notifications",
    purpose: "Export selected, human-readable fields from an authorized dataset instead of receiving an opaque JSON dump.",
    steps: ["Choose a dataset such as Members, Ledger, Bank cycles, Campaigns, Events, or approvals.", "Select only the fields you need and review their labels and explanations.", "Apply filters or a scope if available; check the required capability and record count.", "Export CSV and inspect a few rows before sharing the file."],
    result: "The file contains the selected fields and only the records allowed by your access.",
    notes: ["Export only what is necessary; member balances, emails, and audit payloads may be sensitive.", "Passwords, tokens, and session secrets are not included in the export catalog.", "Exports have row/size limits; narrow the filters if the result exceeds them."],
  },
  "notification-templates": {
    title: "Notification templates", group: "Reporting and notifications",
    purpose: "Manage notification content by trigger and channel, edit multiple languages together, and review available template variables.",
    steps: ["Select a notification trigger/type and channel.", "Review the supported variable list, such as member.firstName, member.email, campaign.name, or points.", "Enter the subject/body for each supported locale.", "Save and review the preview, if available; confirm the template matches the customer's selected language."],
    result: "Triggered notifications use the configured content for the applicable locale and channel.",
    notes: ["Use only listed variables; unsupported names may render blank.", "Never include passwords, tokens, secret codes, or other sensitive information in a template."],
  },
  settings: {
    title: "Settings and Microsoft 365 sign-in", group: "Reporting and notifications",
    purpose: "Configure system options such as Microsoft 365 sign-in and administrative integration settings.",
    prerequisites: "You need settings-management permission. Tenant, client, scope, and callback values must come from your Microsoft 365/IT administrator.",
    steps: ["Open Settings and enable Microsoft sign-in only after confirming the tenant, client ID, scopes, and callback URL.", "Enter and verify configuration according to IT guidance; do not copy secrets from the browser or shared documents.", "Save, test with an authorized account, and verify admin approval if new admin accounts require approval.", "Record the change and responsible person according to your audit policy."],
    result: "Microsoft sign-in works only with valid tenant and callback configuration. Creating an admin account may still require approval from an existing administrator.",
    notes: ["Never record or screenshot secrets, client secrets, tokens, or recovery codes in Logs or documentation.", "An incorrect tenant or callback can block sign-in; keep an authorized backup administrator."],
  },
};

// Rule Book V2: keep built-in guide templates aligned with current flows.
Object.assign(adminGuideEnglish, {
  "program-book": {
    "title": "Program Book: company policy",
    "group": "Credit Program V2",
    "purpose": "Operate the Credit Program under Rule Book V2.",
    "steps": [
      "Vietnam time (UTC+7) is automatic. Super Admin sets the default P expiry, separate P/R yearly Give limits and cash minimum in Program Book.",
      "Configure a monthly/quarterly/half-yearly/yearly Redeem cycle, start date and receipt day. Redemption requires a configured, started cycle.",
      "Append a company credit-value version with currency, effective date and reason. Review reward prices manually after a value change.",
      "Existing redemptions keep their saved price, value and receipt date. The system does not transfer money."
    ],
    "result": "Changes and transactions retain their audit history.",
    "notes": []
  },
  "banks-cycles": {
    "title": "Bank and cycles",
    "group": "Credit Program V2",
    "purpose": "Operate the Credit Program under Rule Book V2.",
    "steps": [
      "Create a cycle first with time to the second and the company recurrence policy. Existing cycle times cannot be edited.",
      "Fund a common cycle budget; classify P/R only when seeding members. Configure automatic funding for later cycles if needed.",
      "Bank reductions correct input mistakes, require a reason and cannot exceed the available bank.",
      "Cycle expiry or closure always clears the unallocated bank. Spending, removal and offboarding never return seeded points to the bank."
    ],
    "result": "Changes and transactions retain their audit history.",
    "notes": []
  },
  "point-types": {
    "title": "P-credit, R-credit and batch expiry",
    "group": "Credit Program V2",
    "purpose": "Operate the Credit Program under Rule Book V2.",
    "steps": [
      "The program provides only P-credit and R-credit. Additional point types cannot be created.",
      "Configure permitted P durations such as 180 or 365 days; select the default in Program Book.",
      "Expiry is assigned to each Seed batch, not point-type creation. Spending consumes the earliest expiry first; notices include 15 days before expiry.",
      "Giving P or R credits the recipient R at 1:1, debits the sender wallet and applies configured limits."
    ],
    "result": "Changes and transactions retain their audit history.",
    "notes": []
  },
  "wallet-adjustments": {
    "title": "Seed and wallet adjustments",
    "group": "Credit Program V2",
    "purpose": "Operate the Credit Program under Rule Book V2.",
    "steps": [
      "Search by name and email, select P/R and add or remove credits.",
      "Enter a whole number and a meaningful reason. P uses its default or a permitted expiry at Seed time.",
      "Select several members for the same allocation, or use Seed allocation upload for different amounts, types and reasons per person.",
      "Positive Seed debits the common bank. Removal does not return credits to the bank and cannot make a wallet negative."
    ],
    "result": "Changes and transactions retain their audit history.",
    "notes": []
  },
  "member-import": {
    "title": "Member import: target balances only",
    "group": "Credit Program V2",
    "purpose": "Operate the Credit Program under Rule Book V2.",
    "steps": [
      "Download the template, select profile columns, and use balance_P / balance_R to set final wallet balances if needed.",
      "For an existing balance of 100, importing 150 adds 50 and 80 removes 20. Blank preserves the balance; 0 clears it. Do not use point_P / point_R.",
      "A P increase uses the default duration, or expiry_days_P selects a permitted duration for the new batch.",
      "Review the editable preview, run Import members, then inspect each row result. Import writes real data. Use Seed allocation upload for signed changes instead of target balances."
    ],
    "result": "Changes and transactions retain their audit history.",
    "notes": []
  },
  "seed-import": {
    "title": "Seed allocation CSV/XLSX",
    "group": "Credit Program V2",
    "purpose": "Operate the Credit Program under Rule Book V2.",
    "steps": [
      "Download the Seed allocation template and enter a member ID or unique email, P/R, signed whole-credit amount and reason per row.",
      "Optionally set a P duration per row; otherwise the default applies. This upload does not create member profiles.",
      "Upload and inspect each row result. Invalid rows do not change points; valid rows are applied.",
      "Retrying the same request retains completed results without duplicate credits. Reconcile failures before submitting corrected allocations as a new request."
    ],
    "result": "Changes and transactions retain their audit history.",
    "notes": []
  },
  "rewards": {
    "title": "Collection and Redeem",
    "group": "Credit Program V2",
    "purpose": "Operate the Credit Program under Rule Book V2.",
    "steps": [
      "Create vouchers, physical gifts, leave or cash rewards with one common credit price, stock and receipt instructions. Keys are generated automatically.",
      "Non-cash rewards accept P, R or a combination. Cash accepts P only; cash value equals spent credits multiplied by the current Program Book value.",
      "Members review the money value, receipt date and wallet split before confirming. A changed credit value requires a fresh confirmation.",
      "Review redemptions and each wallet payment in history/exports. Members can select Use from the receipt date; used rewards leave the available list. There is no new fulfillment or approval flow.",
      "Old Exchange records remain available for accounting. All new redemptions use Collection → Redeem."
    ],
    "result": "Changes and transactions retain their audit history.",
    "notes": []
  },
  "campaigns": {
    "title": "Automated Events",
    "group": "Credit Program V2",
    "purpose": "Operate the Credit Program under Rule Book V2.",
    "steps": [
      "Open Events and configure the award, audience, P/R amount and automatic credit or claim mode.",
      "Configure the trigger in the same form: member joined date, a Date field, fixed date or check-in.",
      "Keys are generated automatically. Manual/external event and February 29 handling selectors are removed; special dates are handled automatically.",
      "Review the budget and schedule before activation. Approval, workflows and projects are not required."
    ],
    "result": "Changes and transactions retain their audit history.",
    "notes": []
  },
  "roles-permissions": {
    "title": "Roles and account creation",
    "group": "Credit Program V2",
    "purpose": "Operate the Credit Program under Rule Book V2.",
    "steps": [
      "Create your own roles and select their permissions. Every custom role has the same permission options and starts with no access. Owner is the protected installation account; existing accounts keep previous roles until reassigned.",
        "In Administrator accounts, select Edit account to change the name or reset the local login password. Leave password blank to keep it; a new password requires confirmation and signs out existing sessions. SSO passwords are managed by Microsoft.",
      "Grant the corresponding Manage capability for bank, Program Book or Setting. Manage permissions delegates company role/account management and SSO approvals, while Owner remains protected.",
      "For a read-only role, enable only the required view/audit/export capabilities. New accounts and SSO approvals require a custom role. The API checks permissions on every request."
    ],
    "result": "Changes and transactions retain their audit history.",
    "notes": []
  },
  "year-end-awards": {
    "title": "Year-end awards",
    "group": "Credit Program V2",
    "purpose": "Operate the Credit Program under Rule Book V2.",
    "steps": [
      "From Badges open Year-end awards and create an award for a year.",
      "Choose a Give, received or balance threshold, or no credit criterion. In the same form choose All active employees or search and select specific employees.",
      "Create saves the configuration only. On the saved award click Assign award (manual) or Evaluate year and assign qualifying awards. The saved recipient group and credit criteria apply; recipient history opens in a popup with dates, search and pagination. Repeating does not duplicate badges."
    ],
    "result": "Changes and transactions retain their audit history.",
    "notes": []
  }
});

// Current member and voucher flow (2026-12-03).
Object.assign(adminGuideEnglish["member-import"] ??= { title: "", group: "", purpose: "", steps: [], result: "" }, {"title": "Member import: profiles only", "purpose": "Import profiles and passwords separately from credit allocation.", "steps": ["Open Members → Member import and download the CSV template.", "Select profile fields. Email is the Portal login; password optionally provisions or resets password access.", "Do not include balance_P, balance_R, point_CODE or expiry columns here. Use Bulk Seed import under Seed credits for credit changes.", "Review and import profiles. INACTIVE still offboards the member and clears wallets according to policy."], "result": "Profiles are updated; import credit columns cannot change wallets.", "notes": ["Changing email synchronizes the login and ends old sessions. Email is unique within a company."]});
Object.assign(adminGuideEnglish["members"] ??= { title: "", group: "", purpose: "", steps: [], result: "" }, {"title": "Members and P-credit batches", "purpose": "View profiles, email login, wallet totals and individual P-credit expiry batches.", "steps": ["Search members by name or email.", "Expand P-credit batches and expiry in the list or profile to view remaining credits, grant time and expiry in Vietnam time.", "Email is the Portal login; no separate username is entered. Set a password when password access is required.", "Editing email updates login; offboarding clears credits without a bank refund."], "result": "Separate P grants remain visible even when their expiry dates match.", "notes": ["An email cannot identify two profiles in one company."]});
Object.assign(adminGuideEnglish["rewards"] ??= { title: "", group: "", purpose: "", steps: [], result: "" }, {"title": "Rewards, vouchers and coupon inventory", "purpose": "Manage rewards and voucher codes in one flow.", "steps": ["Open Rewards → New reward. Choose Voucher, one credit price and accepted wallets.", "Keep Issue a coupon code when members redeem, then save to manage codes.", "Generate codes with prefix/count/length, benefit, channel and validity rules, or add existing unused codes from the same company. Each issued code is private and single-use.", "Copy codes, inspect usage, edit conditions, activate/deactivate or archive from the inventory. Use Reports → Data export for exports.", "Redeeming assigns an unused eligible code; no code means no credit debit. Members use it from the receipt date and subject to its conditions."], "result": "Redeeming, code assignment, wallet debits and stock commit together. Use updates both coupon usage and reward history.", "notes": ["Issued codes are never reassigned. Cancelling an unused voucher refunds credits and invalidates its code. There is no Legacy exchange history tab or coupon approval."]});
Object.assign(adminGuideEnglish["roles-permissions"] ??= { title: "", group: "", purpose: "", steps: [], result: "" }, {"title": "Setting → Roles & permissions", "purpose": "Manage roles inside Setting.", "steps": ["Open Setting → Roles & permissions.", "Select a role and assign required capabilities. Voucher tools need coupon.view/coupon.manage and reward permissions.", "Save and verify with the intended account."], "result": "Navigation and APIs enforce the assigned capabilities.", "notes": []});
Object.assign(adminGuideEnglish["coupons"] ??= { title: "", group: "", purpose: "", steps: [], result: "" }, {"title": "Rewards, vouchers and coupon inventory", "purpose": "Manage rewards and voucher codes in one flow.", "steps": ["Open Rewards → New reward. Choose Voucher, one credit price and accepted wallets.", "Keep Issue a coupon code when members redeem, then save to manage codes.", "Generate codes with prefix/count/length, benefit, channel and validity rules, or add existing unused codes from the same company. Each issued code is private and single-use.", "Copy codes, inspect usage, edit conditions, activate/deactivate or archive from the inventory. Use Reports → Data export for exports.", "Redeeming assigns an unused eligible code; no code means no credit debit. Members use it from the receipt date and subject to its conditions."], "result": "Redeeming, code assignment, wallet debits and stock commit together. Use updates both coupon usage and reward history.", "notes": ["Issued codes are never reassigned. Cancelling an unused voucher refunds credits and invalidates its code. There is no Legacy exchange history tab or coupon approval."]});

// Unified Program Book (2026-12-04).
adminGuideEnglish["program-book"] = {"title": "Program Book: P/R and company policy", "group": "Credit Program V2", "purpose": "Configure credit policy in one place using the Rule Book and company decisions.", "steps": ["Open Policy & bank → Program Book. P/R credit policy is merged here; old registry links also open Program Book.", "Under P-credit, enter permitted day durations, choose the default and optional extra reminders. The 15-day reminder remains required. R-credit never expires.", "Set separate yearly, period and giver–receiver limits for each wallet. Give debits owned credits; a period limit is an additional condition. P→R and R→R are fixed at 1:1 with a mandatory message.", "Set the reward receipt cycle, anchor, receipt day and optional cash minimum. Cash uses P only; R accepts non-cash rewards. Receipt cycles differ from Bank & cycles funding periods.", "Select Save Program Book to commit company and both wallet policies together. The default must belong to the permitted P durations.", "Under Company credit value, append one company-wide version with currency, Vietnam effective time and reason. Review reward prices manually; past redemptions retain their snapshot.", "For expiry operations, expand the P-credit operations group. Run/Force/Reset requires wallet adjustment permission."], "result": "Each setting has one input location; policy changes are audited without rewriting wallet balances or history.", "notes": ["Fixed rules have no editable conversion matrix, separate allowance source or technical JSON field.", "Auditor has read-only access; Super Admin/Owner manages policy. Funding and Seed remain separate operations."]};
{ const topic = adminGuideEnglish["members"]; if (topic) topic.notes = [...(topic.notes ?? []), "Scheduled offboarding uses Vietnam dates; the next 02:00 run deactivates the account and clears credits without bank refund."]; }

const adminGuideCoreScenariosEnglish: Partial<Record<AdminGuideTopic["id"], NonNullable<AdminGuideTopic["scenarios"]>>> = {
  dashboard: [{ title: "Compare credits for one month", when: "You need to review credits Seeded and Redeemed from Nov 1–30, 2026.", steps: ["Set the Dashboard date range to Nov 1–30, 2026.", "Open the Credits Seeded or Points redeemed card to review its detail rows for that range.", "To keep a metric on your personal page, select Customize dashboard, choose a metric, and select Add widget."], expected: "The overview cards and details use the selected dates; the new widget is saved for the current Admin account.", help: "Current balance is a snapshot at the time you view it, not the sum of transactions in the selected range." }],
  "roles-permissions": [{ title: "Allow campaign viewing without running campaigns", when: "An Admin needs to monitor campaigns but must not activate or run them.", steps: ["In Setting → Roles & permissions, create a role with campaign view access only.", "Assign the role to a test Admin account and sign in as that account.", "Open the campaign list and check that run/activate actions are not granted."], expected: "The Admin can view the campaign list but cannot perform campaign actions outside the assigned access.", help: "If the list itself is missing, check view access before granting data-changing access." }],
  members: [{ title: "View each P-credit batch expiry", when: "An received 50 P-credit in two separate Seed operations, one with 180-day expiry and one with 365-day expiry.", steps: ["Open Members and search for An.", "Expand P-credit batches and expiry in the row or member profile.", "Compare each batch's remaining credits, grant date, and expiry."], expected: "The two batches remain separate, each showing its grant time and expiry in Vietnam time.", help: "The wallet total does not show the expiry of each batch; use the batch list to reconcile them." }],
  "member-fields": [{ title: "Add a work anniversary profile field", when: "The company wants to store a start date for member filtering or event schedules.", steps: ["Open Member fields, enter the label Work start date, and choose Date.", "Create the field; the system generates its key.", "Enter a date on a member profile and select the field in a condition or schedule that supports member dates."], expected: "The value is stored as a date and can be selected by supported profile conditions.", help: "Choose Date for date conditions; a Text field does not behave like a date." }],
  "member-import": [{ title: "Update a department without changing a wallet", when: "Update An's department using memberId while preserving the current status and balances.", steps: ["In Members → Member import, download the template and prepare one row with memberId and department.", "Select memberId and department; leave out credit/expiry columns and omit status to keep the current status.", "Review the file, select Import members, then inspect An's row result."], expected: "An's department is updated; status and wallet balances stay as they were because the profile file does not carry them.", help: "Member import is for profiles. Use Bulk Seed import to add or remove credits." }],
  "wallet-adjustments": [{ title: "Seed two P batches with different expiry durations", when: "Program Book allows P expiry of 180 and 365 days, defaults to 365, and the bank has enough credits.", steps: ["Open Seed credits, find An, choose P-credit, and Seed +50.", "Select a 180-day batch expiry, enter a reason, and confirm.", "Seed An again with a 365-day expiry, then open the member profile to view both batches."], expected: "The central bank is reduced by 50 on the first Seed; An's new batch has an expiry based on the selected 180 days. The earlier batch retains its own expiry.", help: "Leaving expiry blank uses the Program Book default; R-credit does not expire." }],
  "banks-cycles": [{ title: "Monthly cycle with automatic funding", when: "Create a cycle starting Jan 1, 2027 at 00:00, repeating monthly, with 10,000 points funded each cycle.", steps: ["In Bank & cycles, choose a monthly repeat, enter the start time in Vietnam time, and set Automatic funding to 10,000.", "Create the cycle; its end time is calculated from the start time and repeat interval.", "Seed 7,000 points during the first cycle. At cycle end, review the closed cycle and the next one."], expected: "The first cycle ends Feb 1 at 00:00 Vietnam time and clears the 3,000 unallocated bank points. The next cycle receives its 10,000 automatic funding when it starts.", help: "Repeat applies to Bank cycles. The reward receipt schedule in Program Book is separate." }],
  ledger: [{ title: "Find a Seed transaction by its reason", when: "An received +100 P-credit with the reason Project milestone.", steps: ["Open Ledger and filter by An or the member ID.", "Choose P-credit and find the transaction with the reason Project milestone.", "Open the row to review the amount, resulting balance, actor, and time."], expected: "The Ledger shows An's Seed row; bank funding appears in the separate bank transaction history.", help: "Bank funding is not tied to a member wallet, so it may not appear as a transaction for An." }],
  segments: [{ title: "Create a live group of Sales employees", when: "You need a dynamic group of employees whose Department is Sales.", steps: ["Open Segments and create a Dynamic segment.", "Add the condition Department equals Sales and review Estimated members.", "Save and open the matching member list to check a few profiles."], expected: "The segment contains employees who match the condition and is evaluated against current data.", help: "A Static segment keeps the members you selected; it does not recalculate from a condition." }],
  "recognition-categories": [{ title: "Add a Give reason for the team", when: "Employees need to choose Team support as a reason when they send Give.", steps: ["Open Recognition categories.", "Create Team support and set it to active.", "Save, then open Give Recognition in the Portal to confirm the category appears."], expected: "The active category is available to select and is recorded with Give context.", help: "A category describes the reason; it does not change the receiving credit type or 1:1 Give ratio." }],
  "tiers-badges": [{ title: "Create a tier requiring both P and R", when: "Silver requires at least 100 P-credit and 50 R-credit.", steps: ["Create the Silver tier and add P-credit 100 and R-credit 50 thresholds.", "Choose AND so both thresholds are required, then save.", "Preview An with 120 P and 40 R, then Bình with 120 P and 50 R."], expected: "An does not qualify because R-credit is below the threshold; Bình qualifies when both thresholds are met.", help: "P-credit and R-credit are checked in their own wallets; they are not added into one total." }],
  campaigns: [{ title: "Automatically issue points on a birthday", when: "The Birthday schedule is active; a campaign gives 10 R-credit to its selected members using Automatic issue.", steps: ["In Events, create a campaign linked to the Birthday schedule and choose its recipients.", "Choose R-credit, enter 10, and select Automatic issue.", "Review the schedule and budget, create the campaign, and activate it when ready."], expected: "When the schedule runs, eligible members receive 10 R-credit automatically and the issuance is recorded.", help: "Member claim creates a claim instead; points enter the wallet after the member claims it." }],
  rewards: [{ title: "Create a voucher with a private code per redemption", when: "Create a 200-credit voucher accepting R-credit, stock 10; the monthly receipt cycle starts Dec 1, 2026 with receipt day 25; its code gives 10% off and is valid Jan 1–Mar 31, 2027.", steps: ["In Rewards → New reward, choose Voucher, set price 200, accept R-credit, set stock to 10, and activate it in the catalog.", "Save the voucher, keep Issue a coupon code enabled, and generate 10 codes with prefix TEAM and length 8; set a 10% benefit and the example validity dates.", "A member with enough R-credit redeems on Jan 20, 2027; the system deducts points immediately and adds the redemption to My Rewards → Active with a Jan 25 receipt date.", "Before Jan 25, Mark as used is unavailable. From the receipt date, the member selects Mark as used after using the voucher; the redemption moves to History."], expected: "One unused code is assigned to the redemption; successful redeem deducts 200 R-credit and reduces stock by one. Mark as used records coupon/reward use.", help: "If code issuance is enabled and no eligible code remains, redemption does not complete and credits are not deducted. Mark as used does not transfer money or deliver a physical item." }],
  coupons: [{ title: "Manage codes for a voucher", when: "Voucher TEAM has 10 codes, each gives 10% off, can be used once, and expires Mar 31, 2027.", steps: ["Open the voucher editor and its coupon inventory.", "Check unassigned codes, uses, expiry, and active status.", "Copy a code for the intended recipient; after a code is assigned to a redemption, check its status and reward history."], expected: "Each redemption receives a private code; a code assigned to a member is not reassigned to another member.", help: "The code's validity window must allow use on or after the receipt date; Use also checks the code's configured conditions." }],
  logs: [{ title: "Find a Program Book change", when: "You need to confirm who saved a new P expiry setting this week.", steps: ["Open Logs and set a date range covering the change.", "Filter by the administrator and Program Book/configuration feature.", "Open the record to review who acted, when, the reason, and changed values."], expected: "The audit record shows the saved change and actor for comparison with the current policy.", help: "A failed request may not create a log; check the save result before concluding that an entry is missing." }],
  "data-export": [{ title: "Export the P/R ledger for a period", when: "You need to reconcile P/R transactions from November 2026.", steps: ["In Reports → Data export, choose the P/R credit ledger dataset.", "Select Member name, Member email, Credit type, Transaction type, Amount, Reason, and Transaction date.", "Export the CSV, then filter Transaction date to November 2026 in a spreadsheet. Data Export has no date-based row filter."], expected: "The CSV contains the selected fields and only records allowed by your access.", help: "Avoid exporting more member or audit data than the reconciliation needs." }],
  "notification-templates": [{ title: "Notify a member when an Admin Seeds credits", when: "The message should show the reason and amount when an Admin issues credits to a member.", steps: ["Open Notification templates and select the credit.adjusted trigger and IN_APP channel.", "Enter vi-VN and en-US content using listed variables such as {{amount}}, {{pointType.name}}, and {{reason}}.", "Save and preview each locale with sample data."], expected: "Admin-issued credit notifications use the member's locale and display the amount, credit type, and transaction reason.", help: "Use only variables supported for the selected trigger; an invented variable may render blank." }],
  settings: [{ title: "Enable Microsoft 365 sign-in", when: "The company wants Admin sign-in through its Microsoft 365 tenant approved by IT.", steps: ["Get the tenant ID, client ID, scopes, and callback URL from the Microsoft 365/IT administrator.", "Open Settings, enter the supplied values, and enable Microsoft sign-in.", "Save and test with an authorized account; check the approval step if a new Admin account is pending activation."], expected: "Accounts in the configured tenant can sign in; a newly created Admin account may still await Owner activation.", help: "Tenant, scope, and callback values differ by environment; use the values supplied by IT." }],
  "program-book": [
    { title: "Monthly receipt date on the 25th and a cash redemption", when: "In Program Book, select Monthly, set the cycle start to Dec 1, 2026, receipt day to 25, cash minimum to 100 P; the credit value is 1,000 VND. An has 500 P and redeems a 200 P cash reward.", steps: ["An redeems 200 P on Dec 10, 2026 in Vietnam time; points are deducted immediately and the redemption appears in My Rewards → Active with receipt date Dec 25.", "Before Dec 25, Mark as used is unavailable.", "From Dec 25, after the real payment process has been handled, An selects Mark as used; the redemption moves to History → Used.", "Another member redeems on Dec 26; open that redemption to see the next month's receipt date."], expected: "The Dec 10 redemption has a Dec 25 receipt date; the Dec 26 redemption has a Jan 25 receipt date. The cash value stays with the confirmed redemption; Mark as used records status and does not transfer money.", help: "The receipt date enables Use in the Portal; it does not refund points or perform payment or delivery." },
    { title: "Give P to R and R to R within configured limits", when: "Example settings: P yearly 120, period 40 per 30 days, same recipient 25 per 30 days; R yearly 80, period 30 per 30 days, same recipient 20 per 30 days.", steps: ["A sender with 100 P and no Give in these windows gives 20 P to An with a message.", "Try to give 15 more P to An in the same 30-day window.", "A different sender with 40 R gives 10 R to Bình with a message."], expected: "The first Give deducts 20 from the sender's P wallet and adds 20 R to An; P yearly, period, and pair usage are counted. The later 15 is rejected because it exceeds the pair cap and creates no transaction. R→R deducts 10 from the sender's R wallet and adds 10 R to Bình under the R limits.", help: "Give always debits the sender's own wallet; period limits are additional quotas, not a replacement wallet. P→R and R→R are both 1:1." },
    { title: "Change credit value from an effective date", when: "Example: the current company value is 1 credit = 1,000 VND; use 1,500 VND starting Jan 1, 2027.", steps: ["Under Company credit value, add a 1,500 VND version effective Jan 1, 2027 in Vietnam time, with a reason.", "Review cash reward prices after adding the version.", "Compare redemptions from before and after the effective time."], expected: "A redemption confirmed after the effective time uses the new version; completed redemptions keep their saved value.", help: "Changing the credit value does not change reward prices or transfer money to a member." },
  ],
  "seed-import": [{ title: "Import a P-credit grant and removal", when: "The file grants An +100 P with expiryDays 180; Bình already has P and needs a −10 correction.", steps: ["Download the Bulk Seed template and enter email or memberId, pointType, signed amount, expiryDays for the P grant, and a reason per row.", "Upload the CSV/XLSX, review each row, and select Apply Bulk Seed.", "If interrupted, use Resume saved Bulk Seed to continue the same batch."], expected: "An receives a new P batch with a 180-day expiry and the bank is debited 100; Bình's P balance drops by 10 without a bank refund. The file does not create member profiles.", help: "A failed row does not change a wallet; read the report before correcting it in a new batch." }],
  "year-end-awards": [{ title: "Assign a badge based on credits received from colleagues during the year", when: "The 2026 award requires at least 100 credits received through colleague Give and considers only An and Bình.", steps: ["Under Badges → Year-end awards, create an award for 2026.", "Choose Credits received from colleagues during the year, set the minimum to 100, choose Specific employees, and select An and Bình.", "Save the configuration, then select Evaluate year and assign qualifying awards.", "Open View recipients to inspect recipients and assignment dates."], expected: "Only selected employees who meet the 2026 colleague-Give received-credit threshold get the badge; recipient history supports search and pagination.", help: "Create only saves the configuration; Evaluate year and assign is the step that evaluates and assigns the badge." }],
};
for (const [id, scenarios] of Object.entries(adminGuideCoreScenariosEnglish)) {
  const topic = adminGuideEnglish[id];
  if (topic) topic.scenarios = scenarios;
}

// Keep the final effective copy aligned with current profile and voucher flows.
{ const topic = adminGuideEnglish["member-fields"]; if (topic) { topic.steps = ["Open Member fields, enter a display label, and choose a data type.", "For a Select field, enter its options; create the field and let the system generate its stable key.", "Update a member profile or import template with a value.", "Use the field in a segment or event when that data type is supported."]; topic.notes = ["Choose Date for dates used in date conditions or event schedules."]; } }
for (const id of ["rewards", "coupons"] as const) {
  const topic = adminGuideEnglish[id];
  if (topic) {
    topic.steps = ["Open Rewards → New reward. Choose Voucher, set one total credit price, accepted wallets, stock, and receipt instructions.", "Save the voucher, keep Issue a coupon code enabled when members redeem, then generate codes with a prefix, quantity, length, benefit, and validity dates.", "An eligible member receives an unused code if one is available; reward, code assignment, stock, and wallet debit are handled in the same transaction.", "From the receipt date, the member can select Use; this records coupon/reward usage subject to the code's conditions."];
    topic.notes = ["With code issuance enabled, redemption cannot complete and credits are not deducted when no eligible code remains.", "An assigned code is never reissued. Cancelling a pending redemption refunds credits and deactivates its code; Use does not pay cash or deliver an item."];
  }
}
{ const topic = adminGuideEnglish["program-book"]; if (topic) topic.notes = ["Company schedules and calendar-year limits use Vietnam time (UTC+7). Reward receipt cycles are separate from Bank cycles.", "Give always debits the sender's wallet; changing credit value does not reprice rewards or rewrite confirmed redemptions."]; }

const adminGuideCoreSummaryEnglish: Partial<Record<AdminGuideTopic["id"], Pick<AdminGuideTopic, "purpose" | "result"> & Partial<Pick<AdminGuideTopic, "prerequisites" | "notes">>>> = {
  dashboard: { purpose: "Review member and credit metrics for a date range, open details, and save built-in widgets to your personal dashboard.", result: "Overview cards and details use the selected dates; widgets and their order are saved for the current Admin account." },
  "roles-permissions": { purpose: "Create and assign access for Admin accounts so each person can reach only the work assigned to them.", result: "Available menus and actions follow the role; view access does not grant permission to change or run data." },
  members: { purpose: "Find member profiles, review P/R balances and each P batch expiry, then update or offboard a member.", result: "Profiles, wallets, and P batches remain available to inspect; offboarding clears balances under policy and does not refund Seed credits to the bank." },
  "member-fields": { purpose: "Define extra profile data such as department, anniversary, or an internal code.", result: "Fields are saved with member profiles and can be used by segments/schedules that support their data type." },
  "member-import": { purpose: "Create or update member profiles in bulk; credit additions and removals use the separate Bulk Seed flow.", result: "Only selected profile fields are updated; this file does not set wallet balances." },
  "wallet-adjustments": { purpose: "Seed P/R into member wallets or remove credits with a reason to allocate or correct balances.", result: "Positive Seed credits the wallet and debits the common bank; negative Seed removes wallet credits without a bank refund. Each new P batch keeps its selected expiry.", prerequisites: "You need Seed/wallet adjustment access (`wallet.adjust`); positive Seed requires enough bank credits, and each change needs a reason." },
  "banks-cycles": { purpose: "Fund and track the central credit budget by cycle, with optional repetition and automatic funding for each period.", result: "A cycle records its times, opening amount, allocations, and bank transactions. At its Vietnam-time end, it closes automatically and clears unallocated bank credits; a repeating next cycle is created and funded if configured.", notes: ["Cycle dates use Vietnam time (UTC+7). Stop repeating prevents a future period; the current cycle still ends and clears unallocated bank credits.", "The reward receipt period in Program Book is separate from Bank cycles."] },
  ledger: { purpose: "Reconcile member P/R changes and central bank transactions by reason, actor, and date.", result: "The Ledger shows wallet transactions and resulting balances; bank funding is available in the separate bank transaction history." },
  segments: { purpose: "Create a dynamic group from profile rules or a static group chosen by an Admin for features that support segments.", result: "Dynamic segments match current data; static segments retain the selected member list." },
  "recognition-categories": { purpose: "Create reasons members can select when sending Give Recognition, making transaction context easier to review.", result: "Active categories appear in Give and are saved with transaction context; a category does not change the credit amount." },
  "tiers-badges": { purpose: "Set tiers from P/R thresholds and badges from separate achievement conditions.", result: "Members who meet the configured thresholds or conditions receive the corresponding tier or badge." },
  campaigns: { purpose: "Configure a scheduled event, recipient group, P/R award, and automatic issue or member claim behavior.", result: "An active campaign runs when its event is scheduled; issuance or claims are recorded according to the chosen mode." },
  rewards: { purpose: "Manage the reward catalog, shared credit price, stock, receipt conditions, and voucher codes assigned to redemptions.", result: "A successful redemption deducts the selected wallet and stock; a voucher code is assigned privately, while Mark as used records that it was used." },
  coupons: { purpose: "Generate and track voucher codes by benefit, validity window, and usage limits.", result: "An unused code can be assigned to an eligible redemption; an assigned code remains with that redemption and is not reissued." },
  logs: { purpose: "Find who made a recorded change, which feature it involved, when it happened, and the reason captured.", result: "Audit records show the actor, feature, time, and details of saved changes for reconciliation." },
  "data-export": { purpose: "Export CSV from an authorized dataset with only the fields needed for a reconciliation or report.", result: "The file contains the selected columns and only records within your access scope." },
  "notification-templates": { purpose: "Edit notification text by trigger, channel, and locale using the supported variable list.", result: "New notifications use the saved template for the matching trigger, channel, and recipient language." },
  settings: { purpose: "Configure system options, including Microsoft 365 sign-in with values supplied by IT.", result: "Admin sign-in works when the tenant and callback are configured correctly; a new Admin account may still need Owner activation if pending." },
  "program-book": { purpose: "Manage P/R policy, Give limits, reward receipt dates, cash minimum, and company credit value in one place.", result: "Settings are audited and apply to new transactions; existing balances, confirmed redemptions, and history stay as recorded.", notes: ["Schedules and calendar-year limits use Vietnam time (UTC+7). Reward receipt cycles are separate from Bank cycles.", "Receipt day is counted from the start of each cycle: the start date is day 1. For example, if a cycle starts on the 10th and receipt day is 5, receipt is on the 14th, not the 5th of the month.", "Member announcement is the policy notice shown to members in the Portal.", "Give always debits the sender's own wallet; changing credit value does not reprice rewards or rewrite confirmed redemptions.", "For yearly, period, and pair Give caps, blank means no limit for that cap; 0 blocks Give under that cap.", "Cash minimum applies to each cash reward redemption paid in P-credit only, not other rewards. Leave it blank for no minimum; if set, it must be a positive whole number of at least 1. Zero is invalid."] },
  "seed-import": { purpose: "Import a CSV/XLSX allocation table to add or remove P/R for existing members, with an amount and reason per row.", result: "Valid rows are applied and reported; failed rows do not change wallets. Seed import does not create or update member profiles." },
  "year-end-awards": { purpose: "Save year-end badge criteria, employee scope, and the evaluation/assignment operation.", result: "After Evaluate year and assign, selected members who meet the criteria receive the badge; recipient history records the assignment date." },
};
for (const [id, summary] of Object.entries(adminGuideCoreSummaryEnglish)) {
  const topic = adminGuideEnglish[id];
  if (topic) Object.assign(topic, summary);
}

{ const topic = adminGuideEnglish["year-end-awards"]; if (topic) topic.notes = [...(topic.notes ?? []), "Delete removes the award configuration and revokes badges assigned by that award; audit history is retained."]; }
{ const topic = adminGuideEnglish["roles-permissions"]; if (topic) topic.notes = [...(topic.notes ?? []), "Only unassigned custom roles can be deleted. Built-in roles such as Super Admin, Admin, and Auditor cannot be deleted; the screen explains why."]; }
