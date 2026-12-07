import type { CustomerGuideTopic } from "./document-guide";

type EnglishTopic = Pick<CustomerGuideTopic, "title" | "area" | "purpose" | "steps" | "result" | "notes" | "scenarios">;

export const customerGuideEnglish: Record<CustomerGuideTopic["id"], EnglishTopic> = {
  "home-balance": {
    title: "Home, balances, and member tier",
    area: "Getting started",
    purpose: "See each point balance, tier progress, points waiting to be claimed, and activities currently available to you.",
    steps: [
      "Sign in with the member account provided to you, then open Home.",
      "Review each wallet separately. Point types and units depend on your program configuration.",
      "If points are waiting for you, open the item to check its campaign, amount, and claim deadline before claiming.",
      "Review your current tier and the requirements for the next tier. Multiple point requirements are shown separately.",
    ],
    result: "Home is your overview. Use More → Transactions for full history, and Points or Rewards for point actions.",
    notes: ["Pending points are not yet part of your spendable balance.", "Points with an expiry policy may show days remaining; the actual policy is configured for each point type."],
  },
  "claim-points": {
    title: "Claim points from a campaign",
    area: "Points and wallets",
    purpose: "A campaign can credit points automatically or ask you to claim the reward before it is added to your wallet.",
    steps: [
      "On Home, open the Points waiting for you card, or use the top-right bell / More → Notifications to find the campaign.",
      "Check the campaign name, point type, amount, and claim deadline.",
      "Select Claim to confirm. You do not need to claim a reward that was already issued automatically.",
      "Open Points to confirm the balance, or More → Transactions to confirm the new transaction.",
    ],
    result: "A successful claim credits the configured wallet and removes the reward from the pending-claim list.",
    notes: ["Claim is available only while the reward is valid and pending.", "If the screen is still processing, do not submit repeatedly; refresh first to check the status."],
    scenarios: [
      { title: "Claim 25 P before the campaign deadline", when: "Illustrative example: a campaign card shows 25 P waiting to be claimed by 20 Dec 2026; you claim on 18 Dec.", steps: ["Open the Home card or notification and check the campaign name, amount, and claim deadline.", "Select Claim once and wait for the result.", "Open Points to check the balance, or Transactions to find the new Earn entry."], expected: "After a successful claim, 25 P is added to the wallet and the pending card disappears.", help: "If the campaign credited points automatically, no claim is needed; check Transactions before trying again." },
    ],
  },
  checkin: {
    title: "Daily check-in rewards",
    area: "Points and wallets",
    purpose: "When a check-in campaign is enabled, record your activity for the day and review it in the activity calendar.",
    steps: [
      "Open Home and look for the Check-in card. It appears only when a check-in program is available to you.",
      "Review the eligible point type and reward, then select Check in today.",
      "The calendar highlights successful check-in days and shows your activity over the displayed history period.",
      "If the campaign uses claim mode, open your pending rewards and claim the points separately.",
    ],
    result: "Each event can be recorded once per local event date. The campaign determines whether points are issued automatically or must be claimed.",
    notes: ["If the card is not shown, there is no check-in campaign currently available to your account.", "The check-in action cannot be used to record a past date."],
    scenarios: [
      { title: "Check in on a specific date", when: "Illustrative example: a campaign awards 5 P for 10 Dec 2026 and uses claim mode.", steps: ["On 10 Dec in the event's local date, select Check in today once.", "Check that 10 Dec is marked in the calendar.", "Open Points waiting for you and claim 5 P if required; then check the wallet or transaction history."], expected: "The event is recorded once for that day; 5 P enters the wallet only after a successful claim.", help: "The actual reward and automatic/claim mode depend on the campaign shown to you." },
    ],
  },
  transactions: {
    title: "Transaction history",
    area: "Points and wallets",
    purpose: "Review points earned, spent, transferred, exchanged, adjusted, expired, or reversed. Sources are shown with readable names where available.",
    steps: [
      "Open More in the bottom navigation, then select Transactions.",
      "Choose a filter such as Earn, Redeem, Adjustment, Received by me, Given by me, Exchange, Expiry, or Reversal.",
      "Expand a row to review its campaign, reward, actor, note, date, amount, and resulting balance.",
      "Refresh the list after an action to see its latest status.",
    ],
    result: "History is read-only. If a transaction looks unfamiliar, share its date, point type, and transaction details with your program administrator.",
    notes: ["Filters only change which rows are shown; they do not change your balance.", "An exchange request may deduct points when submitted. Check Notifications or the exchange history for its status."],
  },
  credits: {
    title: "Points: recognition and exchanges",
    area: "Points and wallets",
    purpose: "Depending on program settings, Points lets you recognize a colleague or request an exchange using a configured rate.",
    steps: [
      "Open Points. Only actions enabled for your account and point types are displayed.",
      "For Give Recognition, choose a source wallet whose funding source is fixed by the administrator, an allowed destination type, and recipient.",
      "Enter the amount and any required message or category. Review the conversion, limits, and recipient amount.",
      "Confirm only after checking the recipient and details. Review the result to see whether the transaction completed or is pending.",
      "For Exchange, choose the point type and payout option, review the estimate, and submit. Track the request in More → Notifications or Points → Exchange & requests.",
    ],
    result: "Transfers follow the configured destination matrix, conversion rate, cycle allowance, and recipient limits. Exchange requests may require admin review.",
    notes: ["An exchange voucher is an internal accounting record; it does not promise an automatic cash payment.", "Rejected or cancelled exchange requests are refunded through the system workflow.", "Do not include sensitive information in recognition messages."],
  },
  notifications: {
    title: "Notifications and read status",
    area: "Account",
    purpose: "Follow campaign claims, exchange requests, project updates, and other account-related outcomes.",
    steps: [
      "Select the top-right bell or open More → Notifications. The red badge shows how many notifications are unread.",
      "Open a notification to read it and follow its link to the related page, if available.",
      "Use Mark as read or Mark as unread on an individual notification.",
      "Use Mark all as read to clear all unread notifications at once.",
    ],
    result: "The unread count decreases as notifications are marked read. You can mark an item unread again from its card.",
    notes: ["Read notifications remain in the list; only their read status and unread count change.", "Email or SMS delivery depends on the program's configured notification channels."],
    scenarios: [
      { title: "Mark one notification as read", when: "Illustrative example: the bell shows 3 unread notifications, including a reminder that a P batch expires on 25 Dec 2026.", steps: ["Open the notification and read its content, expiry date, and point type.", "Select Mark as read on that card.", "Check that the unread count falls from 3 to 2; the notification remains in the list."], expected: "Only read status changes; marking a notice read does not extend a batch or change your balance." },
    ],
  },
  projects: {
    title: "Group projects",
    area: "Account",
    purpose: "Review project invitations, join a project, see basic project details, and view your team. Project budgets and point allocations are restricted administrative information.",
    steps: [
      "Open Projects and review the invitations, active projects, and history tabs.",
      "Open an invitation, review the information shared with you, then Accept or Decline.",
      "For an accepted project, view its Project team roster; the You label identifies your account.",
      "Follow the project status. Completed projects remain available in History as read-only records.",
    ],
    result: "The PM confirms project completion after the work is finished. Any point award follows a separate approval process.",
    notes: ["Members cannot see the project budget, escrow, private distribution information, or individual point allocations.", "The PM can confirm project completion without an in-app task list or checklist.", "If an invitation has expired or is unavailable, ask the PM to invite you again."],
  },
  rewards: {
    title: "Redeem Rewards",
    area: "Spend points",
    purpose: "Browse available rewards and check the wallet and points required to redeem each one.",
    steps: [
      "Open Rewards and choose an item to review its description, price, stock, and eligibility.",
      "Check the required wallet, your balance, tier restrictions, and availability.",
      "Select Redeem, verify the wallet and cost, then confirm the request.",
      "Open your redeemed rewards and press Use when using one. Used rewards leave the available list.",
    ],
    result: "A successful redemption deducts the confirmed points. The reward remains available until you press Use.",
    notes: ["Wishlist items are saved in the current browser.", "Inactive, out-of-stock, or ineligible rewards cannot be redeemed.", "A used reward cannot be used again."],
  },
  badges: {
    title: "Badges and achievements",
    area: "Spend points",
    purpose: "See unlocked and locked badges, then open a badge detail dialog to read its description and any measurable progress.",
    steps: [
      "Open More → Badges and review the unlocked count out of the total.",
      "Choose All, Unlocked, or Locked. Select a badge card to open its detail dialog.",
      "Read the description, status, unlock date if shown, and current/target progress for a locked badge when measurable.",
      "Complete the qualifying activity and refresh Badges after the event has been processed.",
      "To see a colleague's badges, open Colleagues, search for and select an employee, then select an earned badge to read its description.",
    ],
    result: "The detail dialog explains configured badge conditions and measurable progress; unlocked badges are recorded in your achievements.",
    notes: ["A manually granted badge may have no progress bar.", "A badge does not award points unless the program explicitly says so."],
    scenarios: [
      { title: "Read progress in badge details", when: "Illustrative example: a locked badge card shows 4/5 activities.", steps: ["Select the badge card to open its detail dialog.", "Read the description to see which activity counts, and compare the 4/5 progress value.", "After the next activity, refresh Badges to see whether the event has been processed."], expected: "You can tell one measurable unit remains without guessing the condition.", help: "If the description is blank or recorded activity does not change progress, send the badge name and activity time to an administrator." },
      { title: "View a colleague's earned badge", when: "You want to read the description of a badge shown on an employee profile.", steps: ["Open Colleagues and search by name, email, or department.", "Select the employee to open their profile and find Badges earned.", "Select a badge to open its detail dialog and read the description and award date, if shown."], expected: "The dialog shows the description of a badge earned by that colleague.", help: "Colleagues shows earned badges only; use your own Badges page to review badges that are still locked." },
    ],
  },
  profile: {
    title: "Profile and personal preferences",
    area: "Account",
    purpose: "Manage editable profile details, your photo, language, theme, notification preferences, and a copy of your personal data.",
    steps: [
      "Open More → Profile and review your email, phone, department, and displayed custom fields.",
      "Select Edit to update permitted details. Choose an image file if you want to change your profile photo.",
      "Select Save to keep changes, or Cancel to discard them.",
      "Choose a language, Light/Dark/Auto theme, and notification preferences if available.",
      "Use Export my data to request a copy of your personal data.",
    ],
    result: "Saved changes are stored on your member profile and appear after the latest profile data is loaded.",
    notes: ["Your organization may manage the sign-in email, so it may not be editable here.", "Only upload an image you are authorized to use; it is processed before being saved.", "Notification preferences do not remove in-app notifications."],
    scenarios: [
      { title: "Change your language and theme", when: "Illustrative example: your account currently uses English and a dark theme; you want Vietnamese and a light theme.", steps: ["Open More → Profile and choose Vietnamese under Language; it applies immediately.", "Choose the light theme to update the current browser display.", "Reopen the page to confirm the preferences took effect."], expected: "The interface uses the selected language and theme; other profile data stays the same.", help: "Some fields, such as the sign-in email, may be managed by your organization and cannot be edited here." },
    ],
  },
};

// Rule Book V2: keep built-in guide templates aligned with current flows.
Object.assign(customerGuideEnglish, {
  "credits": {
    "title": "Give recognition",
    "area": "Credit Program V2",
    "purpose": "Give Recognition transfers points from your P or R wallet to a colleague's R wallet under program limits; the page previews recipients, the ratio, and any P batch used.",
    "steps": [
      "Choose P or R as the source, then select a colleague from the available list. Search by name, email, or department; only eligible members are listed.",
      "The destination is the R wallet. Under Rule Book V2, P→R and R→R use a 1:1 ratio; check the ratio shown before sending.",
      "For P, Automatic · earliest expiry first is selected by default; you can choose one batch. Automatic can consume multiple batches in expiry order.",
      "Enter whole points and any shared/individual message or category. Give allowance is a period cap, not extra wallet points; both owned balance and allowance must cover the amount.",
      "Review the total, recipient, ratio, batch preview, and remaining limits; confirm and then review sent/received activity."
    ],
    "result": "Give deducts from your owned wallet and also reduces any configured allowance; the recipient receives R at the displayed ratio, with transactions recorded for both sides.",
    "notes": ["Choosing one specific batch spends only from that batch; if it is too small, the request is blocked even when the wallet total is sufficient.", "Pair and yearly caps can block a Give when your wallet and allowance still have points."],
    "scenarios": [
      { title: "Give P from earliest-expiring batches", when: "Illustrative example, not a default configuration: on 10 Dec 2026, you have 100 P; 50 P of Give allowance remains. Batch A has 20 P and expires 15 Dec 2026; Batch B has 80 P and expires 31 Jan 2027. You send 30 P to a colleague.", steps: ["Keep Automatic · earliest expiry first selected; the preview should show 20 P from A and 10 P from B.", "Confirm P→R at 1:1 after checking the recipient and message.", "The system deducts 30 P from your owned wallet and 30 from allowance; A becomes 0 and B becomes 70.", "Open activity/transactions to confirm that the colleague received 30 R."], expected: "Your P balance is 70, allowance remaining is 20, and the colleague receives 30 R; batch times display in UTC+7.", help: "The balances, allowance, and expiry dates displayed for your program are authoritative." },
      { title: "Allowance or selected batch is insufficient", when: "Illustrative example: your P wallet has 100 P but only 20 P of allowance remains; you enter 25 P. Or you select a batch with 20 P and enter 25 P.", steps: ["Read the disabled-action reason and Available source/batch preview.", "If allowance is short, reduce Give to 20 P or less, or wait for an eligible allowance period under your organization's policy.", "If the selected batch is short, choose Automatic to use multiple batches or reduce the amount to the selected batch balance.", "Confirm only after the wallet, allowance, batch, and other limits are valid."], expected: "The system blocks a Give that exceeds allowance or the selected batch; Automatic does not bypass the allowance cap." },
      { title: "A colleague is missing", when: "The person you want to recognize does not appear in the recipient list.", steps: ["Search by name, email, or department; try a shorter search term.", "Check the current result list/pages.", "If the person is still missing, ask an administrator whether the account is active and belongs to this program."], expected: "You send only to a listed member whose identity you have checked.", help: "Do not select someone with a similar name without confirming their email or department." }
    ]
  },
  "rewards": {
    "title": "Collection, Redeem and Use",
    "area": "Credit Program V2",
    "purpose": "Redeem rewards from Collection using the exact credit price, reward type, configured cash value, and receipt schedule; Redeem and marking a reward as used are separate actions.",
    "steps": [
      "Open Collection/Rewards, choose an item, and read its price, stock, description, eligibility, receipt date/schedule, and fulfillment instructions.",
      "A non-cash reward may use P, R, or a split if the page allows it; the total must exactly equal the price. Cash accepts P only.",
      "For cash, check the amount calculated from the current credit value and the minimum P threshold. If the quote changes before confirmation, review the new amount.",
      "Confirm Redeem to deduct points. Rewarded/My redeemed rewards shows the receipt date; Use is available only from that date.",
      "A Voucher redemption assigns one coupon code to that redemption. Enter a purchase amount/channel if requested. After Use succeeds, the reward leaves Active and appears in History.",
      "Cash rewards do not transfer money automatically. Follow the reward's receipt/payment instructions or ask HR."
    ],
    "result": "Redeem records the point deduction and receipt schedule; Use records that the reward was used. A voucher code is linked to your redemption and its use is kept in history.",
    "notes": ["Wishlist saves an item for later but does not reserve stock or a coupon and does not deduct points.", "The receipt date is the earliest date when Use is available under the program schedule; it does not confirm delivery or cash payment.", "Used rewards leave Active; open History to review them."],
    "scenarios": [
      { title: "Split a reward price between P and R", when: "Illustrative example: a non-cash reward costs 150 credits; you have 90 P and 60 R available.", steps: ["Choose 90 P and 60 R if split payment is offered.", "Confirm the total is 90 + 60 = 150 before submitting.", "After Redeem, Transactions may show two debits, 90 P and 60 R; My redeemed rewards still shows one reward."], expected: "The total deduction equals 150; one redemption can create more than one debit row." },
      { title: "Use starts on the receipt date", when: "Illustrative example: you redeem on 3 Dec 2026 and the program schedule shows the next receipt date as 15 Dec 2026.", steps: ["Open My redeemed rewards → Active and read Receipt date.", "Before 15 Dec, Mark as used is unavailable; you do not need to redeem again.", "On or after 15 Dec in the program timezone, open the reward and select Mark as used when you have used it.", "Confirm the reward moves to History with Used status."], expected: "The receipt date controls when Use becomes available; Used is recorded separately from Redeem." },
      { title: "Cash rewards accept P only", when: "Illustrative assumption: 1 P is valued at VND 1,000; a cash reward costs 50 P and the configured minimum is 20 P.", steps: ["Review the displayed value of VND 50,000 and the 20 P minimum.", "Choose P to pay; R or a P/R split is not accepted for a cash reward.", "Confirm only if the quoted value/version is still current; if it changed, refresh and review the new quote.", "Read the reward instructions or ask HR about receipt/payment."], expected: "50 P is recorded at the configured value; the app does not transfer VND 50,000 to your bank account." },
      { title: "Receive and use a voucher code", when: "A voucher has coupon inventory, a receipt date of 15 Dec 2026, and a minimum purchase of VND 200,000 on the IN_APP channel.", steps: ["After Redeem, open My redeemed rewards and copy the private code assigned to this redemption.", "From the receipt date, enter a purchase amount of at least VND 200,000 and select IN_APP if those fields are shown.", "Select Mark as used once. If the code is expired, inactive, or its conditions are unmet, read the message and contact HR."], expected: "One coupon code is assigned to this member's redemption; after use, the reward moves to History and cannot be used again." }
    ]
  },
  "home-balance": {
    "title": "Balances and expiry",
    "area": "Credit Program V2",
    "purpose": "Review spendable P/R balances, P batches by expiry, Give allowance, and dashboard totals for the selected period.",
    "steps": [
      "Home shows P and R balances separately; change the period filter to adjust the dashboard range.",
      "In Points, open batch details to review remaining amount and expiry for each Seed; P batch times display in Vietnam time (UTC+7).",
      "Automatic Give or Redeem from P consumes the earliest-expiring batch first; Give also lets you select one batch explicitly.",
      "Read remaining allowance as a period Give limit, not as wallet balance. Pending claims are not spendable until claimed successfully."
    ],
    "result": "Compare each wallet balance with its expiring batches, allowance, and transaction history; each P Seed keeps its own expiry date.",
    "notes": ["Expiry is attached to the applicable batch, not one shared date for the whole P wallet.", "Allowance is not additional balance; Give still needs enough owned points."],
    "scenarios": [
      { title: "Give/Redeem consumes multiple batches", when: "Illustrative example: on 10 Dec 2026, one P batch has 30 left and expires 15 Dec; another has 70 and expires 31 Jan 2027. You need to spend 40 P.", steps: ["Open batch details to check each remaining amount and expiry.", "With Automatic selected for Give, or when Redeeming, the system takes 30 P from the nearer expiry and 10 P from the next batch.", "After the transaction, compare the first batch at 0 and the second at 60 with the wallet balance/Transactions."], expected: "The total falls by 40 P; credits with the earlier expiry are consumed first and dates display in UTC+7." }
    ]
  },
  "transactions": {
    "title": "Transaction history",
    "area": "Credit Program V2",
    "purpose": "Reconcile each Give, Redeem, adjustment, and expiry; a redemption may have multiple debit rows when it uses more than one wallet.",
    "steps": [
      "Open More → Transactions and filter by time, point type, and credit/debit to narrow the list.",
      "Expand a row to see sender/recipient, point type, reward/reason, time, and resulting balance.",
      "If Redeem was split across P/R, group the rows for the same redemption/reward; one reward can have two debits.",
      "Use Active/History in Rewards to check fulfillment; transaction filters only change which rows are displayed."
    ],
    "result": "Transactions show which points were credited or debited and each resulting balance; reward Used/Cancelled status is in Rewards → History.",
    "notes": ["Two P/R debits do not mean two rewards when they belong to the same redemption.", "Exchange is a historical transaction type in this program version."],
    "scenarios": [
      { title: "Read a split redemption in history", when: "Illustrative example: one reward costing 150 was redeemed with 90 P + 60 R.", steps: ["Filter Transactions by time and open the 90 P Redeem row.", "Find the 60 R row for the same redemption/reward and read each wallet's balance after.", "Open Rewards → My redeemed rewards to confirm one reward; check Active/History separately for whether it was used."], expected: "You reconcile the 150-credit total and distinguish point deductions from fulfillment status." }
    ]
  }
});
delete customerGuideEnglish.projects;
if (customerGuideEnglish.notifications) customerGuideEnglish.notifications.purpose = "Follow credits received, expiry reminders, Events and account notifications.";
