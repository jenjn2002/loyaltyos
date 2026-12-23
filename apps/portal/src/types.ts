export interface MemberProfile {
  id: string;
  email: string | null;
  phone: string | null;
  firstName: string | null;
  lastName: string | null;
  department?: string | null;
  photoUrl?: string | null;
  metadata?: Record<string, unknown> | null;
  memberFields?: Array<{
    key: string;
    label: string;
    type: "TEXT" | "NUMBER" | "BOOLEAN" | "DATE" | "SELECT";
    required: boolean;
    options: string[];
  }>;
  joinedAt: string;
}

export interface Balance {
  wallets?: Array<{
    pointTypeId: string;
    code: string;
    name: string;
    unitLabel: string;
    icon?: string | null;
    balance: number;
    isPrimary: boolean;
  }>;
}

export interface CampaignClaim {
  id: string;
  pointsAwarded: number;
  status: "PENDING" | "CLAIMED" | "EXPIRED";
  claimedAt: string | null;
  createdAt: string;
  campaign: {
    id: string;
    name: string;
    description: string | null;
    eventType: string | null;
    pointType: { id: string; code: string; name: string; unitLabel: string } | null;
  };
}

/** @deprecated Point types are program-defined; use a pointTypeId string. */
export type CreditType = string;

export interface CreditBalance {
  pointTypeId: string;
  code: string;
  name: string;
  unitLabel: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  expiryMode: "NEVER" | "AFTER_DAYS" | "FIXED_DATE" | "PER_GRANT";
  expiryDays: number | null;
  fixedExpiryAt: string | null;
  expiryAt: string | null;
  expiryWarningDays: number[];
  transferable: boolean;
  redeemable: boolean;
  exchangeable: boolean;
  cashEligible: boolean;
  bankEnabled: boolean;
  giveEnabled: boolean;
  giveSource: "BALANCE" | "ALLOWANCE";
  requireGiveMessage: boolean;
  allowMultiRecipient: boolean;
  maxRecipients: number;
  pairLimit: number | null;
  pairLimitPeriodDays: number;
  balance: number;
  totalEarned: number;
  totalSpent: number;
  expiredPoints: number;
  expiryLots?: Array<{ amount: number; expiresAt: string }>;
  creditBatches?: Array<{ id: string; grantTransactionId: string; grantedAt: string | null; originalAmount: number; remainingAmount: number; expiresAt: string }>;
  isPrimary: boolean;
  showZeroBalance: boolean;
  allowance: {
    allocated: number;
    remaining: number;
    cycleStart: string | null;
    cycleEnd: string | null;
    cycleDays: number;
  } | null;
  transferTargets: {
    id: string;
    code: string;
    name: string;
    unitLabel: string;
    color: string | null;
    sourceAmount: number;
    destinationAmount: number;
  }[];
}

export type CustomPointWallet = CreditBalance;

export interface CreditExchangeRate {
  id: string;
  pointTypeId: string;
  version: number;
  valueMinorPerPoint: number;
  voucherValueMinor?: number | null;
  creditCost?: number | null;
  currency: string;
  payoutMechanism: string;
  payoutType: "CASH" | "NON_CASH";
  minPoints: number;
  maxPoints: number | null;
  periodLimitPoints: number | null;
  periodDays: number;
  expiresAt: string | null;
  isActive: boolean;
  pointType: {
    id: string;
    code: string;
    name: string;
    unitLabel: string;
    color: string | null;
  };
}

export type CreditExchangeStatus = "PENDING" | "APPROVED" | "COMPLETED" | "CANCELLED" | "REJECTED";

export interface CreditExchangeRequest {
  id: string;
  documentNumber: string;
  amount: number;
  valueMinor: number;
  currency: string;
  payoutMechanism: string;
  payoutType: string;
  status: CreditExchangeStatus;
  requestedAt: string;
  approvedAt: string | null;
  approvalNote: string | null;
  completedAt: string | null;
  completionReference: string | null;
  completionNote: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  pointType: {
    id: string;
    code: string;
    name: string;
    unitLabel: string;
  };
  approvalRequest?: {
    id: string;
    status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
    currentStepOrder: number | null;
    resolvedAt: string | null;
    resolutionComment: string | null;
  } | null;
}

export interface CreditTransaction {
  id: string;
  pointTypeId: string;
  action: string;
  amount: number;
  balanceAfter: number;
  source: string;
  reason: string | null;
  message: string | null;
  category: string | null;
  counterpartyMemberId: string | null;
  counterparty?: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    email: string | null;
  } | null;
  categoryRef?: { name: string } | null;
  pointType: {
    id: string;
    code: string;
    name: string;
    unitLabel: string;
    color: string | null;
  };
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface CreditHistory {
  items: CreditTransaction[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface CreditCategory {
  id: string;
  name: string;
  description: string | null;
}

export interface RecognitionFeedItem extends CreditTransaction {
  member?: { id: string; firstName: string | null; lastName: string | null; email: string | null };
  counterparty?: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    email: string | null;
  } | null;
}

export interface PointTransaction {
  id: string;
  action: string;
  amount: number;
  balanceAfter: number;
  source: string;
  sourceLabel?: string;
  reason: string | null;
  message: string | null;
  counterparty?: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    email: string | null;
  } | null;
  pointType: {
    id: string;
    code: string;
    name: string;
    unitLabel: string;
    color: string | null;
  };
  createdAt: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface Reward {
  rewardType?: string;
  creditPrice?: number | null;
  faceValueMinor?: number | null;
  currency?: string | null;
  deliveryInstructions?: string | null;
  id: string;
  name: string;
  description: string | null;
  pointsCost: number;
  stock: number | null;
  imageUrl: string | null;
  category: string | null;
  tierRequired: string | null;
  isActive: boolean;
  redemptions?: { id: string; memberId: string }[];
  pointPrices?: {
    id: string;
    pointTypeId: string;
    amount: number;
    pointType: {
      id: string;
      code: string;
      name: string;
      unitLabel: string;
      color: string | null;
    };
    availableBalance?: number;
    eligible?: boolean;
  }[];
}

export interface RewardDetail extends Reward {
  creditValue?: { id: string; valueMinor: number; currency: string } | null;
  cashValueMinor?: number | null;
  maximumCashCredits?: number | null;
  schedule?: { configured: boolean; started: boolean; receiptDate: string | null; stopped?: boolean; exhausted?: boolean };
  eligible?: boolean;
  reason?: string;
}

export interface BadgeProgress {
  progress: number;
  currentValue: number;
  targetValue: number;
  unlocked: boolean;
  unlockedAt: string | null;
  remainingCount: number;
  badge: {
    id: string;
    name: string;
    description: string | null;
    type: string;
    imageUrl: string | null;
  };
}

export interface TierStatus {
  currentTier: {
    id: string;
    name: string;
    rank: number;
    minPoints: number;
    color: string | null;
    iconUrl: string | null;
  } | null;
  nextTier: {
    id: string;
    name: string;
    rank: number;
    minPoints: number;
    qualificationOperator?: "AND" | "OR";
  } | null;
  pointsProgress: number;
  pointsToNext: number | null;
  nextTierProgress?: Array<{
    pointTypeId: string;
    earned: number;
    required: number;
    remaining: number;
  }>;
}

export interface RedeemResult {
  redemption: {
    id: string;
    rewardId: string;
    memberId: string;
    pointsSpent: number;
    cashValueMinor?: number | null;
    currency?: string | null;
    receiptAt?: string | null;
  receiptDecision?: string | null;
  receiptSchedule?: { status: string } | null;
    metadata?: {
      voucherCode?: string;
      rewardName?: string;
      rewardType?: string;
      faceValueMinor?: number | null;
      deliveryInstructions?: string | null;
      creditValueMinor?: number | null;
      receiptDate?: string | null;
      timezone?: string;
    } | null;
  };
  transaction: {
    id?: string;
    transactionId?: string;
    pointTypeId?: string;
    amount: number;
    balanceAfter: number;
  };
  transactions?: Array<{
    id?: string;
    transactionId?: string;
    pointTypeId: string;
    amount: number;
    balanceAfter: number;
  }>;
}

export interface MemberRewardRedemption {
  voucherCoupon?: { code: string; discountType: string; discountValue: number | null; minPurchase: number | null; channels: string[]; isActive: boolean; startsAt: string | null; expiresAt: string | null; usedCount: number } | null;
  documentNumber?: string | null;
  cashValueMinor?: number | null;
  currency?: string | null;
  receiptAt?: string | null;
  receiptDecision?: string | null;
  receiptSchedule?: { status: string } | null;
  payments?: { amount: number; pointType: { code: string; name: string; unitLabel: string } }[];
  id: string;
  rewardId: string;
  pointsSpent: number;
  fulfillmentStatus: "PENDING" | "FULFILLED" | "CANCELLED";
  redeemedAt: string;
  fulfilledAt: string | null;
  cancelledAt: string | null;
  pointTypeId: string | null;
  pointType: { code: string; name: string; unitLabel: string } | null;
  reward: {
    name: string;
    description: string | null;
    rewardType?: string | null;
    faceValueMinor?: number | null;
    deliveryInstructions?: string | null;
  };
}
