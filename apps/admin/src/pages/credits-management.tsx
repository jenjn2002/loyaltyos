import { addReceiptMonths as addCalendarMonths } from "@loyaltyos/core/receipt-calendar";
import { PageTabs, PageTab } from "@/components/ui/page-tabs";
import { SeedImport } from "./seed-import";
import { ui } from "@/lib/ui-text";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRightLeft,
  Banknote,
  Download,
  History,
  Pencil,
  Upload,
  WalletCards,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { configuredProgramId, fetchApi } from "@/lib/api-client";
import { companyDateString, companyDayBounds, formatCompanyDate } from "@/lib/company-time";
import { loadPendingBulk, runBulkSeedPages, type BulkSeedResult } from "@/lib/resumable-bulk";
import { useAdminPermissions } from "@/lib/admin-permissions";
import { isAutomaticExchangeCompletion, type ExchangeAdminIdentity, type ExchangeApprovalRequest } from "@/lib/exchange-approval";
import { createUuid } from "@/lib/random-uuid";
import type { Member } from "@/types";
import i18n from "@/i18n";

interface PointType {
  id: string;
  code: string;
  name: string;
  unitLabel: string;
  color: string | null;
  isActive: boolean;
  archivedAt: string | null;
  bankEnabled: boolean;
  exchangeable: boolean;
  cashEligible: boolean;
  expiryMode: string;
  expiryOptionsDays: number[];
}
interface ImportMemberField {
  id: string;
  key: string;
  label: string;
  type: "TEXT" | "NUMBER" | "BOOLEAN" | "DATE" | "SELECT";
  required: boolean;
  isActive: boolean;
  options: string[] | null;
}
interface Bank {
  pointTypeId: string;
  code: string;
  name: string;
  color: string | null;
  balance: number;
}
interface LedgerItem {
  id: string;
  memberId: string;
  pointTypeId: string;
  action: string;
  amount: number;
  balanceAfter: number;
  reason: string | null;
  message: string | null;
  actorType: string | null;
  actorId: string | null;
  createdAt: string;
  source?: string;
  sourceLabel?: string;
  expiresAt?: string | null;
  exchangeRequestId?: string | null;
  exchangeRequest?: Pick<ExchangeRequest, "id" | "documentNumber" | "payoutType" | "valueMinor" | "currency" | "payoutMechanism" | "status"> | null;
  metadata?: Record<string, unknown> | null;
  reversedFromId?: string | null;
  reversedById?: string | null;
  counterparty?: LedgerItem["member"];
  categoryRef?: { name: string } | null;
  actor?: BankTransaction["actor"];
  pointType: { code: string; name: string; unitLabel: string };
  member?: {
    id: string;
    email: string | null;
    firstName: string | null;
    lastName: string | null;
  };
}
interface Page<T> {
  items: T[];
  total: number;
  page: number;
  totalPages: number;
}
interface Rate {
  id: string;
  pointTypeId: string;
  version: number;
  valueMinorPerPoint: number;
  voucherValueMinor: number | null;
  creditCost: number | null;
  currency: string;
  payoutMechanism: string;
  payoutType: "CASH" | "NON_CASH";
  minPoints: number;
  maxPoints: number | null;
  periodLimitPoints: number | null;
  periodDays: number;
  expiresAt: string | null;
  isActive: boolean;
  pointType: { code: string; name: string; unitLabel: string };
  createdBy?: { id: string; name: string; email: string | null } | null;
}
interface ExchangeRequest {
  id: string;
  documentNumber: string;
  member: { id: string; email: string | null; firstName: string | null; lastName: string | null };
  pointType: { code: string; name: string; unitLabel: string };
  amount: number;
  valueMinor: number;
  currency: string;
  payoutMechanism: string;
  payoutType: string;
  status: "PENDING" | "APPROVED" | "COMPLETED" | "CANCELLED" | "REJECTED";
  requestedAt: string;
  approvedAt: string | null;
  approvedBy: string | null;
  approvedByAdmin: ExchangeAdminIdentity | null;
  approvalNote: string | null;
  completedAt: string | null;
  completedBy: string | null;
  completedByAdmin: ExchangeAdminIdentity | null;
  completionReference: string | null;
  completionNote: string | null;
  cancellationReason: string | null;
  exchangeRate: { version: number; valueMinorPerPoint: number };
  approvalRequest: ExchangeApprovalRequest | null;
}
interface Category {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdBy?: { id: string; name: string; email: string | null } | null;
}
interface Cycle {
  id: string;
  pointTypeId: string;
  startsAt: string;
  endsAt: string;
  createdAt: string;
  status: string;
  opening: number;
  allocated: number;
  closing: number;
  clearedAt: string | null;
  clearReason: string | null;
  clearBankOnClose: boolean;
  repeatIntervalMonths: number;
  repeatTimezone: string;
  note: string | null;
  pointType: { code: string; name: string; unitLabel: string };
  createdBy?: { id: string; name: string; email: string | null } | null;
  closedBy?: { id: string; name: string; email: string | null; type: string } | null;
}
interface CycleDetail extends Cycle {
  pointType: { id: string; code: string; name: string; unitLabel: string };
  transactions: Page<BankTransaction>;
}
interface BankTransaction {
  id: string;
  pointTypeId: string;
  amount: number;
  balanceAfter: number;
  type: string;
  reason: string;
  actorId: string;
  cycleId: string | null;
  createdAt: string;
  pointType: { id: string; code: string; name: string; unitLabel: string };
  cycle: { id: string; startsAt: string; endsAt: string; status: string } | null;
  actor?: { id: string; name: string; email: string | null; type: string } | null;
}
type LedgerSource = "wallet" | "bank";
interface BulkBatch {
  id: string;
  totalRows: number;
  successRows: number;
  failedRows: number;
  status: string;
  report?: { row: number; status: string; error?: string }[];
}

export type CreditsSection = "wallets" | "banks" | "ledger" | "exchange" | "categories" | "import";

const BULK_REQUIRED_FIELDS = ["email"] as const;

export function canonicalImportField(value: string): string {
  const unquoted = value.replace(/^\uFEFF/, "").trim().replace(/^"([\s\S]*)"$/, "$1").replaceAll('""', '"');
  const normalized = unquoted.trim().replace(/[\s-]+/g, "_").toLowerCase();
  return normalized === "external_id" ? "externalid" : normalized;
}
const BULK_OPTIONAL_MEMBER_FIELDS = [
  "memberId",
  "externalId",
  "phone",
  "firstName",
  "lastName",
  "department",
  "photoUrl",
  "status",
  "password",
] as const;
const LEGACY_BULK_HEADER = "email,firstName,lastName,status";

function buildBulkHeader(_types: PointType[], selectedFields: string[] = [...BULK_REQUIRED_FIELDS]): string {
  return selectedFields.filter(field => !/^(?:balance|expiry|point|credit)_/i.test(field)).join(",");
}

function importFieldLabel(field: string, _types: PointType[], memberFields: ImportMemberField[] = []): string {
  if (field.startsWith("custom:")) {
    const customField = memberFields.find((item) => item.key === field.slice("custom:".length));
    return customField ? `${customField.label} · ${ui("Member field")}` : field;
  }
  const labels: Record<string, string> = {
    memberId: "Member ID",
    email: "Email",
    externalId: "External ID",
    phone: "Phone",
    firstName: "First name",
    lastName: "Last name",
    department: "Department",
    photoUrl: "Photo URL",
    status: "Status",
    username: "Username",
    password: "Password",
  };
  return ui(labels[field] ?? field);
}

const SECTION_COPY: Record<CreditsSection, { title: string; description: string }> = {
  wallets: {
    title: "Seed credits",
    description:
      "Add or remove value from a member's selected point wallet with a mandatory audit reason.",
  },
  banks: {
    title: "Credit bank & cycles",
    description: "Manage the company’s total credit bank and its funding cycles.",
  },
  ledger: {
    title: "Credit ledger",
    description: "Search the immutable transaction stream across members and point types.",
  },
  exchange: {
    title: "Legacy exchange history",
    description:
      "Review read-only historical Exchange records. New reward redemptions are managed in The Collection.",
  },
  categories: {
    title: "Recognition categories",
    description: "Configure the optional reporting categories available to member recognition.",
  },
  import: {
    title: "Member import",
    description:
      "Import member profiles and login passwords. Use Bulk Seed import to add or remove credits.",
  },
};

const selectClass = "h-10 w-full rounded-md border bg-background px-3 text-sm";

function requestKey(): string {
  return `${createUuid()}-${Date.now().toString(36)}`;
}

function containsDecimalSeparator(value: string): boolean {
  return /[.,]/.test(value);
}

function Field({
  id,
  label,
  help,
  children,
}: {
  id: string;
  label: string;
  help: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <div>
      <Label htmlFor={id} data-help={help} className="mb-1.5 block">
        {label}
      </Label>
      {children}
    </div>
  );
}

function displayName(member: ExchangeRequest["member"] | LedgerItem["member"]): string {
  if (!member) return "Unknown member";
  const fullName = [member.firstName, member.lastName].filter(Boolean).join(" ");
  if (fullName) return fullName;
  return member.email ?? "Unknown member";
}

function exchangeAdminLabel(admin: ExchangeAdminIdentity | null): string {
  return admin?.name || admin?.email || ui("System / legacy");
}

function exchangeCompletionNote(note: string): string {
  const prefix = "Automatically completed after final workflow approval.";
  if (i18n.language.startsWith("vi") && note.startsWith(prefix)) {
    return `Tự động hoàn tất sau lượt phê duyệt cuối cùng của quy trình.${note.slice(prefix.length)}`;
  }
  return note;
}

function isBankTransaction(item: LedgerItem | BankTransaction): item is BankTransaction {
  return "cycle" in item && "type" in item;
}

function transactionReasonLabel(item: LedgerItem | BankTransaction): string {
  if (isBankTransaction(item) || item.action !== "EXCHANGE") return item.reason ?? "—";

  const metadata = item.metadata && typeof item.metadata === "object" && !Array.isArray(item.metadata)
    ? item.metadata
    : {};
  const documentNumber = item.exchangeRequest?.documentNumber?.trim()
    || (typeof metadata.documentNumber === "string" ? metadata.documentNumber.trim() : "");
  const payoutType = item.exchangeRequest?.payoutType ?? metadata.payoutType;
  const generatedReason = documentNumber && (payoutType === "CASH" || payoutType === "NON_CASH")
    ? `Point exchange: ${documentNumber} · ${payoutType === "CASH" ? "Cash" : "Non-cash"}`
    : null;
  if (item.reason?.trim() && item.reason !== generatedReason) return item.reason;

  const vietnamese = i18n.language.startsWith("vi");
  const title = vietnamese ? "Đổi điểm" : "Point exchange";
  const payoutLabel = payoutType === "CASH"
    ? (vietnamese ? "Tiền mặt" : "Cash")
    : payoutType === "NON_CASH" ? (vietnamese ? "Phi tiền mặt" : "Non-cash") : null;
  return `${title}${documentNumber ? `: ${documentNumber}` : ""}${payoutLabel ? ` · ${payoutLabel}` : ""}`;
}

function actorLabel(item: LedgerItem | BankTransaction): string {
  if (item.actor && item.actor.type !== "EXTERNAL") return [ui(item.actor.name), item.actor.email].filter(Boolean).join(" · ");
  if (isBankTransaction(item)) return item.actorId || "—";
  if (!item.actorId) return item.actorType ?? "—";
  return `${item.actorType ?? "—"}: ${item.actorId}`;
}

function transactionSourceLabel(item: LedgerItem): string {
  if (item.sourceLabel) return item.sourceLabel;
  if (item.source?.startsWith("admin:")) {
    const actor = item.actor;
    const name = actor ? [actor.name, actor.email].filter(Boolean).join(" · ") : "";
    return name ? `${ui("Admin Seed")} · ${name}` : ui("Admin Seed");
  }
  return item.source || "—";
}

function bankTransactionTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    ISSUANCE: "Bank funding",
    ALLOCATION: "Member issuance",
    AUTO_ISSUANCE: "Automatic issuance",
    GIVE_ALLOCATION: "Give allowance used",
    CORRECTION: "Bank correction",
    RETURN: "Returned to bank",
    PROJECT_FUNDING: "Project budget reserved",
    PROJECT_RETURN: "Unused project budget returned",
  };
  return ui(labels[type] ?? type);
}
function formatAdminDate(value: string, withTime = false): string {
  const locale = i18n.language.startsWith("vi") ? "vi-VN" : "en-US";
  const options: Intl.DateTimeFormatOptions = withTime ? { dateStyle: "short", timeStyle: "short" } : { dateStyle: "short" };
  return new Intl.DateTimeFormat(locale, options).format(new Date(value));
}


export function CreditsManagementPage({
  section = "wallets",
  exchangeView = "rates",
}: {
  section?: CreditsSection;
  exchangeView?: "rates" | "requests";
}): JSX.Element {
  const [creditTab, setCreditTab] = useState("cycle");

  const permissions = useAdminPermissions();
  const canBankManage = permissions.can("bank.manage");
  const canBankView = permissions.can("bank.view");
  const canExchangeManage = permissions.can("exchange.manage") && exchangeView !== "requests";
  const canExchangeComplete = permissions.can("exchange.complete") && exchangeView !== "requests";
  const canRecognitionManage = permissions.can("recognition.manage");
  const canAdjustWallets = permissions.can("wallet.adjust");
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<string | null>(null);
  const exchangeTab = exchangeView;
  const [exchangeStatus, setExchangeStatus] = useState("");
  const [exchangePage, setExchangePage] = useState(1);
  const [bankTypeId, setBankTypeId] = useState("");
  const [bankMovement, setBankMovement] = useState<"FUND" | "CORRECT">("FUND");
  const [bankAmount, setBankAmount] = useState("1000");
  const [bankReason, setBankReason] = useState("");
  const bankOperation = useRef<{ signature: string; key: string } | null>(null);
  const bankCorrectionConfirmation = useRef("");
  const singleSeedOperation = useRef<{ signature: string; key: string } | null>(null);
  const seedConfirmation = useRef("");
  const [adjustMemberId, setAdjustMemberId] = useState("");
  const [adjustMemberSearch, setAdjustMemberSearch] = useState("");
  const [debouncedAdjustMemberSearch, setDebouncedAdjustMemberSearch] = useState("");
  const [adjustMode, setAdjustMode] = useState<"single" | "bulk">("single");
  const [bulkMemberLabels, setBulkMemberLabels] = useState<Record<string, string>>({});
  const [selectedBulkMemberIds, setSelectedBulkMemberIds] = useState<string[]>([]);
  const bulkStorageKey = `bulk-seed:${configuredProgramId()}`;
  const [pendingBulk, setPendingBulk] = useState(() => loadPendingBulk(window.localStorage, bulkStorageKey));
  const [bulkSeedReport, setBulkSeedReport] = useState<BulkSeedResult | null>(null);
  const [adjustTypeId, setAdjustTypeId] = useState("");
  const [seedDirection, setSeedDirection] = useState<"ADD" | "REMOVE">("ADD");
  const [adjustAmount, setAdjustAmount] = useState("100");
  const [adjustExpiryPeriod, setAdjustExpiryPeriod] = useState("custom");
  const [adjustExpiryDate, setAdjustExpiryDate] = useState("");
  const [adjustReason, setAdjustReason] = useState("");
  const [ledgerTypeId, setLedgerTypeId] = useState("");
  const [ledgerMemberId, setLedgerMemberId] = useState("");
  const [ledgerDepartment, setLedgerDepartment] = useState("");
  const [ledgerMinAmount, setLedgerMinAmount] = useState("");
  const [ledgerMaxAmount, setLedgerMaxAmount] = useState("");
  const [ledgerCategory, setLedgerCategory] = useState("");
  const invalidLedgerAmounts = [ledgerMinAmount, ledgerMaxAmount].some((value) => value !== "" && (!/^\d+$/.test(value) || Number(value) > 2147483647)) || Boolean(ledgerMinAmount && ledgerMaxAmount && Number(ledgerMinAmount) > Number(ledgerMaxAmount));
  const [ledgerAction, setLedgerAction] = useState("");
  const [ledgerDirection, setLedgerDirection] = useState<"" | "increase" | "decrease">("");
  const [ledgerSource, setLedgerSource] = useState<LedgerSource>("wallet");
  const [ledgerPage, setLedgerPage] = useState(1);
  const [ledgerFrom, setLedgerFrom] = useState("");
  const [ledgerTo, setLedgerTo] = useState("");
  const invalidLedgerDates = Boolean(ledgerFrom && ledgerTo && ledgerFrom > ledgerTo);
  const bankAmountIsDecimal = containsDecimalSeparator(bankAmount);
  const adjustAmountIsDecimal = containsDecimalSeparator(adjustAmount);
  const [rateTypeId, setRateTypeId] = useState("");
  const [ratePayout, setRatePayout] = useState<"CASH" | "NON_CASH">("NON_CASH");
  const [voucherValue, setVoucherValue] = useState("100000");
  const [voucherCost, setVoucherCost] = useState("1000");
  const [rateCurrency, setRateCurrency] = useState("USD");
  const [rateMechanism, setRateMechanism] = useState("Gift card");
  const [, setRateMin] = useState("1");
  const [, setRateMax] = useState("");
  const [ratePeriodLimit, setRatePeriodLimit] = useState("");
  const [ratePeriodDays, setRatePeriodDays] = useState("30");
  const [rateLimitMode, setRateLimitMode] = useState<"NONE" | "ROLLING">("NONE");
  const [rateExpiryMode, setRateExpiryMode] = useState<"NEVER" | "DATE">("NEVER");
  const [rateExpiryDate, setRateExpiryDate] = useState("");
  const [sourceRate, setSourceRate] = useState<Rate | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [categoryDescription, setCategoryDescription] = useState("");
  const [cycleTypeId, setCycleTypeId] = useState("");
  const [cycleStart, setCycleStart] = useState("");
  const [cycleEnd, setCycleEnd] = useState("");
  const [cycleNote, setCycleNote] = useState("");
  const [cycleAutomaticFund, setCycleAutomaticFund] = useState("0");
  const [cycleRepeatIntervalMonths, setCycleRepeatIntervalMonths] = useState(0);
  const [selectedCycleId, setSelectedCycleId] = useState<string | null>(null);
  const [cycleDetailPage, setCycleDetailPage] = useState(1);
  const [bulkFormat, setBulkFormat] = useState<"csv" | "xlsx">("csv");
  const [bulkSelectedFields, setBulkSelectedFields] = useState<string[]>([...BULK_REQUIRED_FIELDS]);
  const [bulkContent, setBulkContent] = useState(`${buildBulkHeader([], [...BULK_REQUIRED_FIELDS])}\n`);
  const [bulkSourceName, setBulkSourceName] = useState("members.csv");
  const [bulkResult, setBulkResult] = useState<BulkBatch | null>(null);
  const [bulkFileError, setBulkFileError] = useState<string | null>(null);
  const [bulkFileReading, setBulkFileReading] = useState(false);
  const bulkFileReadSequence = useRef(0);

  const pointTypes = useQuery({
    queryKey: ["point-types", "credits", permissions.can("point_type.view")],
    queryFn: () => fetchApi<PointType[]>(permissions.can("point_type.view") ? "/admin/point-types" : "/point-types"),
    enabled: permissions.isSuccess && section !== "import",
  });
  const activeTypes = useMemo(
    () => (pointTypes.data ?? []).filter((type) => type.isActive && !type.archivedAt),
    [pointTypes.data],
  );
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedAdjustMemberSearch(adjustMemberSearch.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [adjustMemberSearch]);
  const adjustmentMemberSearch = useQuery({
    queryKey: ["credits", "adjust-member-search", debouncedAdjustMemberSearch],
    queryFn: () => fetchApi<Page<Member>>(`/admin/credits/member-search?search=${encodeURIComponent(debouncedAdjustMemberSearch)}`),
    enabled: canAdjustWallets && (adjustMode === "bulk" || !adjustMemberId) && debouncedAdjustMemberSearch.length >= 2,
  });
  const importMemberFields = useQuery({
    queryKey: ["member-fields", "bulk-import"],
    queryFn: () => fetchApi<ImportMemberField[]>("/admin/member-fields"),
    enabled: section === "import",
  });
  const activeMemberFields = useMemo(
    () => (importMemberFields.data ?? []).filter((field) => field.isActive),
    [importMemberFields.data],
  );
  const importFieldOptions = useMemo(
    () => [
      ...BULK_REQUIRED_FIELDS.map((key) => ({ key, mandatory: true })),
      ...BULK_OPTIONAL_MEMBER_FIELDS.map((key) => ({ key, mandatory: false })),
      ...activeMemberFields.map((field) => ({ key: `custom:${field.key}`, mandatory: field.required })),
    ],
    [activeMemberFields],
  );
  useEffect(() => {
    const requiredCustom = activeMemberFields.filter((field) => field.required).map((field) => `custom:${field.key}`);
    if (!requiredCustom.length) return;
    const selected = [...new Set([...BULK_REQUIRED_FIELDS, ...requiredCustom])];
    setBulkSelectedFields((current) => [...new Set([...current, ...requiredCustom])]);
    const emptyTemplate = `${buildBulkHeader([], [...BULK_REQUIRED_FIELDS])}\n`;
    setBulkContent((current) => current === emptyTemplate ? `${buildBulkHeader(activeTypes, selected)}\n` : current);
  }, [activeMemberFields, activeTypes]);
  const banks = useQuery({
    queryKey: ["credits", "banks"],
    queryFn: () => fetchApi<Bank[]>("/admin/credits/bank"),
    enabled: section === "banks",
  });
  const rates = useQuery({
    queryKey: ["credits", "admin-rates"],
    queryFn: () => fetchApi<Rate[]>("/admin/credits/exchange-rates"),
    enabled: section === "exchange",
  });
  const requests = useQuery({
    queryKey: ["credits", "exchange-requests", exchangeStatus, exchangePage],
    queryFn: () =>
      fetchApi<Page<ExchangeRequest>>(`/admin/credits/exchange-requests?page=${exchangePage}&pageSize=20${exchangeStatus ? `&status=${exchangeStatus}` : ""}`),
    enabled: section === "exchange",
  });
  const categories = useQuery({
    queryKey: ["credits", "admin-categories"],
    queryFn: () => fetchApi<Category[]>("/admin/credits/categories"),
    enabled: section === "categories" || (section === "ledger" && permissions.can("recognition.view")),
  });
  const cycles = useQuery({
    queryKey: ["credits", "bank-cycles"],
    queryFn: () => fetchApi<Cycle[]>("/admin/credits/bank/cycles"),
    enabled: section === "banks",
  });
  const cycleDetail = useQuery({
    queryKey: ["credits", "bank-cycle", selectedCycleId, cycleDetailPage],
    queryFn: () => fetchApi<CycleDetail>(`/admin/credits/bank/cycles/${selectedCycleId}?page=${cycleDetailPage}&pageSize=25`),
    enabled: section === "banks" && Boolean(selectedCycleId),
  });
  const ledger = useQuery<Page<LedgerItem | BankTransaction>>({
    queryKey: [
      "credits",
      "ledger",
      ledgerSource,
      ledgerPage,
      ledgerTypeId,
      ledgerMemberId,
      ledgerAction,
      ledgerDirection,
      ledgerFrom, ledgerTo, ledgerDepartment, ledgerMinAmount, ledgerMaxAmount, ledgerCategory,
    ],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(ledgerPage), pageSize: "25" });
      if (ledgerFrom) params.set("from", new Date(`${ledgerFrom}T00:00:00`).toISOString());
      if (ledgerTo) params.set("to", new Date(`${ledgerTo}T23:59:59.999`).toISOString());
      if (ledgerTypeId) params.set("pointTypeId", ledgerTypeId);
      if (ledgerDirection) params.set("direction", ledgerDirection);
      if (ledgerSource === "bank") {
        if (ledgerAction) params.set("type", ledgerAction);
        return fetchApi<Page<BankTransaction>>(
          `/admin/credits/bank/transactions?${params.toString()}`,
        );
      }
      if (ledgerMemberId.trim()) params.set("member", ledgerMemberId.trim());
      if (ledgerDepartment.trim()) params.set("department", ledgerDepartment.trim());
      if (ledgerMinAmount !== "") params.set("minAmount", ledgerMinAmount);
      if (ledgerMaxAmount !== "") params.set("maxAmount", ledgerMaxAmount);
      if (ledgerCategory) params.set("categoryId", ledgerCategory);
      if (ledgerAction) params.set("action", ledgerAction);
      return fetchApi<Page<LedgerItem>>(`/admin/credits/transactions?${params.toString()}`);
    },
    enabled: section === "ledger" && !invalidLedgerDates && (ledgerSource !== "wallet" || !invalidLedgerAmounts),
  });

  useEffect(() => {
    const first = activeTypes[0]?.id ?? "";
    const firstBank = activeTypes.find((type) => type.code === "P" && type.bankEnabled)?.id ?? activeTypes.find((type) => type.bankEnabled)?.id ?? "";
    const firstExchange = activeTypes.find((type) => type.exchangeable)?.id ?? "";
    if (!bankTypeId) setBankTypeId(firstBank);
    if (!adjustTypeId) setAdjustTypeId(first);
    if (!rateTypeId) setRateTypeId(firstExchange);
    if (!cycleTypeId) setCycleTypeId(firstBank);
  }, [activeTypes, adjustTypeId, bankTypeId, cycleTypeId, rateTypeId]);

  useEffect(() => {
    const currentHeader = bulkContent.split(/\r?\n/, 1)[0] ?? "";
    if (currentHeader !== LEGACY_BULK_HEADER) return;
    setBulkSelectedFields([...BULK_REQUIRED_FIELDS]);
    setBulkContent(`${buildBulkHeader(activeTypes, [...BULK_REQUIRED_FIELDS])}\n`);
  }, [activeTypes, bulkContent]);

  const refresh = async (): Promise<void> => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["credits"] }),
      queryClient.invalidateQueries({ queryKey: ["members"] }),
    ]);
  };

  const issueBank = useMutation({
    mutationFn: () => {
      const signature = JSON.stringify([bankMovement, bankTypeId, bankAmount, bankReason]);
      const operation = bankOperation.current?.signature === signature
        ? bankOperation.current
        : { signature, key: requestKey() };
      bankOperation.current = operation;
      return fetchApi(bankMovement === "FUND" ? "/admin/credits/bank/issue" : "/admin/credits/bank/correct", {
        method: "POST",
        headers: { "Idempotency-Key": operation.key },
        body: JSON.stringify({
          pointTypeId: bankTypeId,
          amount: Number(bankAmount),
          reason: bankReason,
        }),
      });
    },
    onSuccess: async () => {
      setNotice(ui(bankMovement === "FUND" ? "Bank funded." : "Bank balance corrected."));
      setBankReason("");
      bankOperation.current = null;
      bankCorrectionConfirmation.current = "";
      await refresh();
    },
    onError: (error: Error) => {
      setNotice(error.message === "Point bank cycle required" ? ui("Open a company bank cycle before adding funds. Funding is available before the cycle starts.") : error.message === "Point bank insufficient" ? ui("The correction cannot make the bank balance negative.") : error.message);
    },
  });
  const seedExpiryDate = adjustExpiryPeriod === "custom"
    ? adjustExpiryDate
    : addCalendarMonths(companyDateString(new Date()), Number(adjustExpiryPeriod));
  let seedExpiresAt: string | undefined;
  try {
    if (seedExpiryDate) seedExpiresAt = companyDayBounds(seedExpiryDate, seedExpiryDate).to;
  } catch { /* Invalid date keeps the Seed action disabled. */ }
  const invalidSeedExpiry = seedDirection === "ADD" && activeTypes.find(type => type.id === adjustTypeId)?.expiryMode === "PER_GRANT" && (!seedExpiresAt || new Date(seedExpiresAt).getTime() <= Date.now());
  const adjust = useMutation({
    mutationFn: () => {
      const signature = JSON.stringify([adjustMemberId, adjustTypeId, seedDirection, adjustAmount, seedExpiryDate, adjustReason]);
      const operation = singleSeedOperation.current?.signature === signature
        ? singleSeedOperation.current
        : { signature, key: requestKey() };
      singleSeedOperation.current = operation;
      return fetchApi("/admin/credits/adjust", {
        method: "POST",
        headers: { "Idempotency-Key": operation.key },
        body: JSON.stringify({
          memberId: adjustMemberId,
          pointTypeId: adjustTypeId,
          amount: (seedDirection === "REMOVE" ? -1 : 1) * Math.abs(Number(adjustAmount)),
          reason: adjustReason,
          ...(seedDirection === "ADD" && activeTypes.find(type => type.id === adjustTypeId)?.expiryMode === "PER_GRANT" && seedExpiryDate ? { expiresAt: seedExpiresAt } : {}),
        }),
      });
    },
    onSuccess: async () => {
      setNotice(ui("Seed applied."));
      setAdjustReason("");
      singleSeedOperation.current = null;
      seedConfirmation.current = "";
      await refresh();
    },
    onError: (error: Error) => {
      setNotice(error.message);
    },
  });
  const bulkAdjust = useMutation({
    mutationFn: () => runBulkSeedPages({
      storage: window.localStorage, storageKey: bulkStorageKey, createKey: requestKey,
      input: {
        memberIds: selectedBulkMemberIds, pointTypeId: adjustTypeId,
        amount: (seedDirection === "REMOVE" ? -1 : 1) * Math.abs(Number(adjustAmount)),
        reason: adjustReason, ...(seedDirection === "ADD" && activeTypes.find(type => type.id === adjustTypeId)?.expiryMode === "PER_GRANT" && seedExpiryDate ? { expiresAt: seedExpiresAt } : {}),
      },
      send: (key, body) => fetchApi<BulkSeedResult>("/admin/credits/adjust/bulk", { method: "POST", headers: { "Idempotency-Key": key }, body: JSON.stringify(body) }),
      pending: setPendingBulk,
      progress: (result) => { setBulkSeedReport(result); setNotice(`${ui("Seed progress")}: ${result.successRows + result.failedRows}/${result.totalRows} · ${ui("Failed")}: ${result.failedRows}`); },
    }),
    onSuccess: async (result) => {
      setNotice(`${ui("Bulk Seed applied to")} ${result.successRows} ${ui("members")}. ${ui("Failed")}: ${result.failedRows}`);
      setAdjustReason(""); setSelectedBulkMemberIds([]); await refresh();
    },
    onError: async (error: Error) => { setNotice(`${error.message} ${ui("Progress is saved. Retry to continue the same run.")}`); await refresh(); },
  });
  const createRate = useMutation({
    mutationFn: () =>
      fetchApi("/admin/credits/exchange-rates", {
        method: "POST",
        body: JSON.stringify({
          pointTypeId: rateTypeId,
          valueMinorPerPoint: Math.max(1, Math.round(Number(voucherValue) * 100 / Number(voucherCost))),
          voucherValueMinor: Math.round(Number(voucherValue) * 100),
          creditCost: Number(voucherCost),
          ...(sourceRate ? { replacesRateId: sourceRate.id } : {}),
          currency: rateCurrency,
          payoutMechanism: rateMechanism,
          payoutType: ratePayout,
          minPoints: Number(voucherCost),
          maxPoints: Number(voucherCost),
          ...(rateLimitMode === "ROLLING" ? { periodLimitPoints: Number(ratePeriodLimit) } : {}),
          periodDays: rateLimitMode === "ROLLING" ? Number(ratePeriodDays) : 30,
          expiresAt: rateExpiryMode === "DATE"
            ? new Date(`${rateExpiryDate}T23:59:59.999`).toISOString()
            : null,
        }),
      }),
    onSuccess: async () => {
      setNotice(ui("New exchange-rate version activated."));
      setSourceRate(null);
      await refresh();
    },
    onError: (error: Error) => {
      setNotice(error.message);
    },
  });

  const editRateAsNewVersion = (rate: Rate): void => {
    setSourceRate(rate);
    setRateTypeId(rate.pointTypeId);
    setRatePayout(rate.payoutType);
    setVoucherValue(rate.voucherValueMinor == null ? "" : String(rate.voucherValueMinor / 100));
    setVoucherCost(rate.creditCost == null ? "" : String(rate.creditCost));
    setRateCurrency(rate.currency);
    setRateMechanism(rate.payoutMechanism);
    setRateMin(String(rate.minPoints));
    setRateMax(rate.maxPoints == null ? "" : String(rate.maxPoints));
    setRatePeriodLimit(
      rate.periodLimitPoints == null ? "" : String(rate.periodLimitPoints),
    );
    setRatePeriodDays(String(rate.periodDays));
    setRateLimitMode(rate.periodLimitPoints == null ? "NONE" : "ROLLING");
    setRateExpiryMode(rate.expiresAt ? "DATE" : "NEVER");
    if (rate.expiresAt) {
      const expiry = new Date(rate.expiresAt);
      setRateExpiryDate([
        String(expiry.getFullYear()),
        String(expiry.getMonth() + 1).padStart(2, "0"),
        String(expiry.getDate()).padStart(2, "0"),
      ].join("-"));
    } else {
      setRateExpiryDate("");
    }
    setNotice(
      `${ui("Version")} ${String(rate.version)} ${ui("loaded. Saving will create a new version and preserve voucher history.")}`,
    );
  };
  const transitionExchange = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "approve" | "complete" | "cancel" }) => {
      const reason = action === "cancel" ? window.prompt(ui("Cancellation reason")) : null;
      if (action === "cancel" && !reason?.trim())
        throw new Error(ui("A cancellation reason is required."));
      const approvalNote = action === "approve" ? window.prompt(ui("Approval note (optional)")) : null;
      const reference =
        action === "complete" ? window.prompt(ui("Accounting or payment reference (required)")) : null;
      if (action === "complete" && !reference?.trim())
        throw new Error(ui("An accounting or payment reference is required."));
      const completionNote =
        action === "complete" ? window.prompt(ui("Completion note (optional)")) : null;
      const approvalNoteValue = approvalNote?.trim();
      const completionNoteValue = completionNote?.trim();
      return fetchApi(`/admin/credits/exchange-requests/${id}/${action}`, {
        method: "POST",
        ...(action === "cancel"
          ? { body: JSON.stringify({ status: "CANCELLED", reason }) }
          : action === "approve"
            ? {
                body: JSON.stringify({
                  note: approvalNoteValue === "" ? undefined : approvalNoteValue,
                }),
              }
            : {
                body: JSON.stringify({
                  reference,
                  note: completionNoteValue === "" ? undefined : completionNoteValue,
                }),
              }),
      });
    },
    onSuccess: async () => {
      setNotice(ui("Exchange request updated."));
      await refresh();
    },
    onError: (error: Error) => {
      setNotice(error.message);
    },
  });
  const createCategory = useMutation({
    mutationFn: () =>
      fetchApi("/admin/credits/categories", {
        method: "POST",
        body: JSON.stringify({ name: categoryName, description: categoryDescription || undefined }),
      }),
    onSuccess: async () => {
      setCategoryName("");
      setCategoryDescription("");
      setNotice(ui("Category created."));
      await refresh();
    },
    onError: (error: Error) => {
      setNotice(error.message);
    },
  });
  const updateCategory = useMutation({
    mutationFn: ({ category, remove }: { category: Category; remove?: boolean }) =>
      fetchApi(`/admin/credits/categories/${category.id}`, {
        method: remove ? "DELETE" : "PATCH",
        ...(remove ? {} : { body: JSON.stringify({ isActive: !category.isActive }) }),
      }),
    onSuccess: async () => {
      setNotice(ui("Category updated."));
      await refresh();
    },
    onError: (error: Error) => {
      setNotice(error.message);
    },
  });
  const openCycle = useMutation({
    mutationFn: async (input: {pointTypeId:string;clearBankOnClose:boolean;repeatIntervalMonths:number;automaticFund:number;startsAt?:string;endsAt?:string;note?:string}) => {
      const { startsAt, endsAt, ...settings } = input;
      return fetchApi("/admin/credits/bank/cycles/open", {method:"POST",body:JSON.stringify({
        ...settings,
        ...(startsAt ? { startsAt: companyDayBounds(startsAt, startsAt).from } : {}),
        ...(settings.repeatIntervalMonths === 0 && endsAt ? { endsAt: companyDayBounds(endsAt, endsAt).to } : {}),
      })});
    },
    onSuccess: async () => {
      setNotice(ui("Bank cycle opened."));
      await refresh();
    },
    onError: (error: Error) => {
      setNotice(error.message);
    },
  });
  const stopCycleRepeat = useMutation({
    mutationFn: (id: string) => fetchApi(`/admin/credits/bank/cycles/${id}/stop-repeat`, { method: "POST", body: "{}" }),
    onSuccess: async () => { setNotice(ui("Cycle repetition stopped. The current cycle will close and clear bank at its scheduled end.")); await refresh(); },
    onError: (error: Error) => setNotice(error.message),
  });
  const clearCycle = useMutation({
    mutationFn: (id: string) => {
      const reason = window.prompt(ui("Reason for closing this bank cycle"));
      if (!reason) throw new Error(ui("A reason is required."));
      return fetchApi(`/admin/credits/bank/cycles/${id}/clear`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
    },
    onSuccess: async () => {
      setNotice(ui("Bank cycle closed."));
      await refresh();
    },
    onError: (error: Error) => {
      setNotice(error.message);
    },
  });
  const bulkImport = useMutation({
    mutationFn: () =>
      fetchApi<BulkBatch>("/admin/members/bulk", {
        method: "POST",
        body: JSON.stringify({
          format: bulkFormat,
          content: bulkContent,
          selectedFields: bulkSelectedFields,
          sourceName: bulkSourceName,
        }),
      }),
    onSuccess: async (result) => {
      setBulkResult(result);
      setNotice(
        `${ui("Bulk import")} ${result.status.toLowerCase()}: ${String(result.successRows)} ${ui("succeeded")}, ${String(result.failedRows)} ${ui("failed")}.`,
      );
      await refresh();
    },
    onError: (error: Error) => {
      setNotice(error.message);
    },
  });

  const readBulkFile = (file: File, input: HTMLInputElement): void => {
    if (bulkImport.isPending) return;
    const sequence = ++bulkFileReadSequence.current;
    const lowerName = file.name.toLowerCase();
    const isXlsx = lowerName.endsWith(".xlsx");
    const isCsv = lowerName.endsWith(".csv");
    setBulkContent("");
    setBulkResult(null);
    setBulkFileError(null);
    bulkImport.reset();
    setNotice(null);
    if (!isCsv && !isXlsx) {
      setBulkFileReading(false);
      setBulkFileError(ui("Choose a CSV or XLSX file."));
      input.value = "";
      return;
    }

    setBulkSourceName(file.name);
    setBulkFormat(isXlsx ? "xlsx" : "csv");
    setBulkFileReading(true);
    const reader = new FileReader();
    reader.onerror = () => {
      if (sequence !== bulkFileReadSequence.current) return;
      setBulkFileReading(false);
      setBulkContent("");
      setBulkFileError(ui("Unable to read the selected import file."));
      input.value = "";
    };
    reader.onload = () => {
      if (sequence !== bulkFileReadSequence.current) return;
      setBulkFileReading(false);
      const result = String(reader.result ?? "");
      const content = isXlsx ? (result.split(",")[1] ?? "") : result;
      if (!content) {
        setBulkContent("");
        setBulkFileError(ui("The selected import file is empty or could not be read."));
        input.value = "";
        return;
      }
      setBulkContent(content);
      setBulkFileError(null);
      if (!isXlsx) {
        const headers = content
          .split(/\r?\n/)
          .map((line) => line.split(",").map((value) => value.trim()))
          .find((line) => line.some((value) => ["email", "externalid", "external_id", "memberid"].includes(canonicalImportField(value))));
        if (headers?.length) {
          setBulkSelectedFields([
            ...BULK_REQUIRED_FIELDS,
            ...headers.flatMap((header) => {
              const canonical = canonicalImportField(header);
              const field = importFieldOptions.find((option) => canonicalImportField(option.key) === canonical)?.key;
              return field && !BULK_REQUIRED_FIELDS.includes(field as (typeof BULK_REQUIRED_FIELDS)[number]) ? [field] : [];
            }),
          ]);
        }
      }
    };
    if (isXlsx) reader.readAsDataURL(file);
    else reader.readAsText(file);
  };

  const downloadImportTemplate = (): void => {
    const header = buildBulkHeader(activeTypes, bulkSelectedFields);
    const example = header
      .split(",")
      .map((column) => {
        if (column === "email") return "sample.member@example.com";
        if (column === "externalId") return "external-001";
        if (column === "phone") return "+84123456789";
        if (column === "firstName") return "Sample";
        if (column === "lastName") return "Member";
        if (column === "department") return "Sales";
        if (column === "photoUrl") return "https://example.com/avatar.jpg";
        if (column === "status") return "ACTIVE";
        if (column === "password") return "";
        return "";
      })
      .join(",");
    const url = URL.createObjectURL(
      new Blob([`${header}\n${example}\n`], { type: "text/csv;charset=utf-8" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "loyaltyos-member-import-template.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const cycleDetailData = cycleDetail.data?.id === selectedCycleId ? cycleDetail.data : null;
  const cycleTransactionPages = Math.max(
    1,
    cycleDetailData?.transactions.totalPages ?? 1,
  );

  return (
    <div className="space-y-6 pb-10">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-bold">
          <WalletCards /> {ui(SECTION_COPY[section].title)}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{ui(SECTION_COPY[section].description)}</p>
      </div>
      {notice && (
        <div role={section === "import" && bulkImport.isError ? "alert" : "status"} className={`rounded-md border p-3 text-sm ${section === "import" && bulkImport.isError ? "border-destructive/50 text-destructive" : "bg-muted"}`}>
          {notice}
        </div>
      )}

      <PageTabs label="Credit management sections" value={creditTab} onValueChange={setCreditTab} tabs={section === "banks" ? [{value:"cycle",label:"Create cycle",show:canBankManage},{value:"funding",label:"Bank balance and funding"},{value:"history",label:"Cycle history"}] : section === "wallets" ? [{value:"manual",label:"Manual Seed"},{value:"import",label:"CSV import",show:canAdjustWallets}] : []}>
      {section === "banks" && canBankManage && <PageTab value="cycle"><Card><CardHeader><CardTitle>{ui("Create bank cycle")}</CardTitle></CardHeader><CardContent>
                {canBankManage && <div className="space-y-3 rounded-md border bg-muted/20 p-4">
                  <p className="font-medium">{ui("Create bank cycle")}</p>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <Field id="cycle-start-top" label={ui("Starts at")} help={ui("Starts at the beginning of the selected day in Vietnam time. Leave blank to start today.")}>
                      <Input id="cycle-start-top" type="date" value={cycleStart} onChange={(event) => setCycleStart(event.target.value)} />
                    </Field>
                    <Field id="cycle-repeat-top" label={ui("Repeat cycle")} help={ui("Automatically create the next cycle at the end of each period.")}>
                      <select id="cycle-repeat-top" className={selectClass} value={cycleRepeatIntervalMonths} onChange={(event) => setCycleRepeatIntervalMonths(Number(event.target.value))}>
                        <option value={0}>{ui("Does not repeat")}</option><option value={1}>{ui("Monthly")}</option><option value={3}>{ui("Quarterly")}</option><option value={6}>{ui("Twice a year")}</option><option value={12}>{ui("Yearly")}</option>
                      </select>
                    </Field>
                    {cycleRepeatIntervalMonths === 0 && <Field id="cycle-end-top" label={ui("Ends at")} help={ui("Ends at the end of the selected day in Vietnam time.")}>
                      <Input id="cycle-end-top" type="date" value={cycleEnd} onChange={(event) => setCycleEnd(event.target.value)} />
                    </Field>}
                    <Field id="cycle-automatic-fund" label={ui("Funding at each cycle start")} help={ui("Total credits automatically added when each period starts. Set 0 for manual funding.")}><Input id="cycle-automatic-fund" type="number" step="1" min="0" value={cycleAutomaticFund} onChange={(event) => setCycleAutomaticFund(event.target.value)} /></Field>
                    <Field id="cycle-note-top" label={ui("Cycle note")} help={ui("Optional operational context for this cycle.")}>
                      <Input id="cycle-note-top" value={cycleNote} onChange={(event) => setCycleNote(event.target.value)} />
                    </Field>
                  </div>
                  <p className="text-sm text-muted-foreground">{ui("Unallocated bank credits are always cleared when the cycle ends or is closed. Member wallet balances are unaffected.")}</p>
                  {cycleRepeatIntervalMonths > 0 && <p className="text-sm text-muted-foreground">{ui("The end time is calculated automatically from Starts at and the selected repeat interval. Month-end dates use the last valid day.")}</p>}
                  <p className="text-xs text-muted-foreground">{ui("Dates and repetition use Vietnam time (UTC+7).")}</p>
                  <Button disabledReason={ui(openCycle.isPending ? "Creating cycle…" : !cycleTypeId ? "Wait for the company bank to load." : "Automatic funding must be a whole number of zero or more.")} disabled={!cycleTypeId || !Number.isSafeInteger(Number(cycleAutomaticFund)) || Number(cycleAutomaticFund) < 0 || openCycle.isPending} onClick={() => openCycle.mutate({pointTypeId:cycleTypeId,clearBankOnClose:true,repeatIntervalMonths:cycleRepeatIntervalMonths,automaticFund:Number(cycleAutomaticFund),...(cycleStart ? {startsAt:cycleStart} : {}),...(cycleRepeatIntervalMonths === 0 && cycleEnd ? {endsAt:cycleEnd} : {}),...(cycleNote ? {note:cycleNote} : {})})}>{ui("Create cycle")}</Button>
                </div>}
      </CardContent></Card></PageTab>}
      {(section === "banks" || section === "wallets") && (
        <PageTab value={section === "banks" ? "funding" : "manual"}><div className="grid gap-6">
          {section === "banks" && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Banknote />{ui("Credit bank")}</CardTitle>
                <CardDescription>{ui("Create the cycle first, then fund the total cycle bank before seeding points to members.")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {banks.isLoading && <p role="status" className="text-sm text-muted-foreground">{ui("Loading company bank balance…")}</p>}
                {banks.isError && (
                  <div role="alert" className="flex flex-wrap items-center gap-3 rounded-md border border-destructive/50 p-3 text-sm">
                    <p className="flex-1">{ui("Unable to load the company bank balance.")}</p>
                    <Button type="button" size="sm" variant="outline" onClick={() => void banks.refetch()}>{ui("Retry")}</Button>
                  </div>
                )}
                {!banks.isLoading && !banks.isError && !(banks.data?.length) && (
                  <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">{ui("The company bank balance is not available yet.")}</p>
                )}
                {!banks.isLoading && !banks.isError && Boolean(banks.data?.length) && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {(banks.data ?? []).map((bank) => (
                      <div
                        key={bank.pointTypeId}
                        className="rounded-md border p-3"
                        style={{ borderTopColor: bank.color ?? undefined, borderTopWidth: 3 }}
                      >
                        <p className="text-sm text-muted-foreground">{bank.name}</p>
                        <p className="text-2xl font-bold">{bank.balance.toLocaleString()}</p>
                      </div>
                    ))}
                  </div>
                )}
                {canBankManage && <div className="grid gap-3 sm:grid-cols-2">
                  <Field id="bank-movement" label={ui("Bank action")} help={ui("Use a correction only to fix a mistaken bank entry. The balance cannot become negative.")}>
                    <select id="bank-movement" className={selectClass} value={bankMovement} onChange={(event) => setBankMovement(event.target.value as "FUND" | "CORRECT")}>
                      <option value="FUND">{ui("Add funds to cycle")}</option>
                      <option value="CORRECT">{ui("Correct an entry")}</option>
                    </select>
                  </Field>
                  <Field
                    id="bank-amount"
                    label={ui(bankMovement === "FUND" ? "Funding amount" : "Correction amount")}
                    help={ui(bankMovement === "FUND" ? "Positive amount added to the selected central bank." : "Positive amount removed to correct a mistaken bank entry. It cannot exceed the current bank balance.")}
                  >
                    <Input
                      id="bank-amount"
                      type="text"
                      inputMode="numeric"
                      value={bankAmount}
                      onChange={(event) => {
                        setBankAmount(event.target.value);
                      }}
                    />
                    {bankAmountIsDecimal && <p role="alert" className="mt-1 text-xs text-destructive">{ui("Decimals and commas are not allowed. Enter a whole number.")}</p>}
                  </Field>
                  <Field
                    id="bank-reason"
                    label={ui(bankMovement === "FUND" ? "Funding reason" : "Correction reason")}
                    help={ui("Enter a meaningful audit reason (at least 5 characters). Corrections are only for incorrect bank entries.")}
                  >
                    <Input
                      id="bank-reason"
                      value={bankReason}
                      onChange={(event) => {
                        setBankReason(event.target.value);
                      }}
                    />
                  </Field>
                  {bankMovement === "FUND" && !cycles.isLoading && !cycles.isError && !cycles.data?.some((cycle) => cycle.status === "OPEN" && new Date(cycle.endsAt).getTime() > Date.now()) && (
                    <p className="self-end text-sm text-muted-foreground sm:col-span-2">{ui("Create a company bank cycle before adding funds.")}</p>
                  )}
                  <Button
                    className="self-end"
                    disabledReason={[
                      issueBank.isPending && ui("Processing…"),
                      bankMovement === "FUND" && !cycles.data?.some(cycle=>cycle.status==="OPEN" && new Date(cycle.endsAt).getTime()>Date.now()) && ui("Create a company bank cycle before adding funds."),
                      !bankTypeId && ui("Wait for the company bank to load."),
                      (!Number.isInteger(Number(bankAmount)) || Number(bankAmount)<=0 || bankAmountIsDecimal) && ui("Enter a positive whole number for Amount."),
                      bankReason.trim().length<5 && ui("Enter a meaningful reason of at least 5 characters."),
                    ].filter(Boolean).join(" ")}
                    disabled={(bankMovement === "FUND" && !cycles.data?.some((cycle) => cycle.status === "OPEN" && new Date(cycle.endsAt).getTime() > Date.now())) || !bankTypeId || bankReason.trim().length < 5 || bankAmountIsDecimal || !Number.isInteger(Number(bankAmount)) || Number(bankAmount) <= 0 || issueBank.isPending}
                    onClick={() => {
                      if (bankMovement === "CORRECT") {
                        const signature = JSON.stringify([bankMovement, bankTypeId, bankAmount, bankReason]);
                        if (bankCorrectionConfirmation.current !== signature) {
                          const confirmation = `${ui("Correct the company bank by removing this amount?")} ${Number(bankAmount).toLocaleString()} ${ui("credits")} · ${bankReason}`;
                          if (!window.confirm(confirmation)) return;
                          bankCorrectionConfirmation.current = signature;
                        }
                      }
                      issueBank.mutate();
                    }}
                  >{ui(bankMovement === "FUND" ? "Fund bank" : "Correct bank balance")}</Button>
                </div>}
              </CardContent>
            </Card>
          )}

          {section === "wallets" && (
            <Card>
              <CardHeader>
                <CardTitle>{ui("Seed credits")}</CardTitle>
                <CardDescription>{ui("Seed credits for one employee or a selected group. Seed (+) uses bank; Seed (−) removes points without returning them to bank.")}</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                <div className="flex gap-2 sm:col-span-2">
                  <Button type="button" size="sm" variant={adjustMode === "single" ? "default" : "outline"} onClick={() => setAdjustMode("single")}>{ui("One member")}</Button>
                  <Button type="button" size="sm" variant={adjustMode === "bulk" ? "default" : "outline"} onClick={() => setAdjustMode("bulk")}>{ui("Bulk members")}</Button>
                </div>
                {adjustMode === "bulk" && <p className="text-sm text-muted-foreground sm:col-span-2">{ui("Bulk Seed saves each recipient separately. Successful recipients remain saved; failures are reported separately.")}</p>}
                <Field id="seed-direction" label={ui("Seed action")} help={ui("Seed (+) draws from bank. Seed (−) removes credits without a bank refund.")}><select id="seed-direction" className={selectClass} value={seedDirection} onChange={(event) => setSeedDirection(event.target.value as "ADD" | "REMOVE")}><option value="ADD">{ui("Seed (+): add credits")}</option><option value="REMOVE">{ui("Seed (−): remove credits, no bank refund")}</option></select></Field>
                <Field
                  id="adjust-member"
                  label={ui(adjustMode === "bulk" ? "Search and select members" : "Search member")}
                  help={ui("Search by name, email, or member ID, then select the member.")}
                >
                  <Input
                    id="adjust-member"
                    value={adjustMemberSearch}
                    placeholder={ui("Name, email, or member ID")}
                    onChange={(event) => {
                      setAdjustMemberSearch(event.target.value);
                      setAdjustMemberId("");
                    }}
                  />

                  {(adjustMode === "bulk" || !adjustMemberId) && debouncedAdjustMemberSearch.length >= 2 && <div className="mt-2 max-h-48 overflow-y-auto rounded-md border">
                    {adjustmentMemberSearch.isFetching && <p className="p-2 text-xs text-muted-foreground">{ui("Searching members…")}</p>}
                    {(adjustmentMemberSearch.data?.items ?? []).map((member) => {
                      const name = [member.firstName, member.lastName].filter(Boolean).join(" ") || member.id;
                      const selected = selectedBulkMemberIds.includes(member.id);
                      return <button key={member.id} type="button" className="block w-full border-b p-2 text-left text-sm last:border-b-0 hover:bg-muted" onClick={() => {
                        setBulkMemberLabels((current) => ({ ...current, [member.id]: `${name} · ${member.email ?? "—"}` }));
                        if (adjustMode === "bulk") setSelectedBulkMemberIds((current) => selected ? current.filter((id) => id !== member.id) : [...current, member.id]);
                        else { setAdjustMemberId(member.id); setAdjustMemberSearch(`${name} · ${member.email ?? member.id}`); }
                      }}>
                        <span className="block font-medium">{adjustMode === "bulk" && <span className="mr-2" aria-hidden="true">{selected ? "☑" : "☐"}</span>}{name}</span><span className="block text-xs text-muted-foreground">{member.email ?? "—"}{member.department ? ` · ${member.department}` : ""}</span>
                      </button>;
                    })}
                    {!adjustmentMemberSearch.isFetching && !(adjustmentMemberSearch.data?.items.length) && <p className="p-2 text-xs text-muted-foreground">{ui("No members found.")}</p>}
                  </div>}
                  {adjustMode === "bulk" && selectedBulkMemberIds.length > 0 && <p className="mt-2 text-xs text-muted-foreground">{selectedBulkMemberIds.length} {ui("members selected")}</p>}
                  {adjustMode === "bulk" && selectedBulkMemberIds.length > 0 && <div className="flex flex-wrap gap-2">{selectedBulkMemberIds.map((memberId) => <Button key={memberId} type="button" size="sm" variant="secondary" onClick={() => setSelectedBulkMemberIds((current) => current.filter((id) => id !== memberId))}>{bulkMemberLabels[memberId] ?? memberId} ×</Button>)}</div>}
                </Field>
                <Field id="adjust-type" label={ui("Point type")} help={ui("Configured wallet to adjust.")}>
                  <select
                    id="adjust-type"
                    className={selectClass}
                    value={adjustTypeId}
                    onChange={(event) => {
                      setAdjustTypeId(event.target.value);
                    }}
                  >
                    {activeTypes.map((type) => (
                      <option key={type.id} value={type.id}>
                        {type.name}
                      </option>
                    ))}
                  </select>
                </Field>
                {seedDirection === "ADD" && activeTypes.find((type) => type.id === adjustTypeId)?.expiryMode === "PER_GRANT" && <Field id="adjust-expiry-period" label={ui("Batch expiry")} help={ui("Choose a date or a duration from the Seed date. Credits expire at the end of the selected day in Vietnam time (UTC+7). Shorter months use their last day.")}>
                  <select id="adjust-expiry-period" className={selectClass} value={adjustExpiryPeriod} onChange={(event) => setAdjustExpiryPeriod(event.target.value)}>
                    <option value="custom">{ui("Choose a date")}</option>
                    <option value="1">{ui("1 month")}</option>
                    <option value="3">{ui("Quarter (3 months)")}</option>
                    <option value="6">{ui("Half-year (6 months)")}</option>
                    <option value="12">{ui("1 year")}</option>
                  </select>
                  {adjustExpiryPeriod === "custom" && <div className="mt-2 space-y-2">
                    <Label htmlFor="adjust-expiry-date">{ui("Batch expiry date")}</Label>
                    <Input id="adjust-expiry-date" type="date" min={companyDateString(new Date())} value={adjustExpiryDate} onChange={(event) => setAdjustExpiryDate(event.target.value)} />
                  </div>}
                  {seedExpiryDate && seedExpiresAt && <p className="mt-2 text-sm">{ui("Expires on")}: {formatCompanyDate(seedExpiresAt, i18n.language)}</p>}
                </Field>}
                <Field
                  id="adjust-amount"
                  label={ui("Amount")}
                  help={ui("Enter a positive amount. The selected direction controls whether it is added or removed.")}
                >
                  <Input
                    id="adjust-amount"
                    type="text"
                    inputMode="numeric"
                    value={adjustAmount}
                    onChange={(event) => {
                      setAdjustAmount(event.target.value);
                    }}
                  />
                  {adjustAmountIsDecimal && <p role="alert" className="mt-1 text-xs text-destructive">{ui("Decimals and commas are not allowed. Enter a whole number.")}</p>}
                </Field>
                <Field
                  id="adjust-reason"
                  label={ui("Seed reason")}
                  help={ui("Mandatory business reason retained in ledger and audit log.")}
                >
                  <Input
                    id="adjust-reason"
                    value={adjustReason}
                    onChange={(event) => {
                      setAdjustReason(event.target.value);
                    }}
                  />
                </Field>
                <Button
                  className="self-end sm:col-span-2"
                  disabledReason={[
                    (adjust.isPending || bulkAdjust.isPending) && ui("Processing…"),
                    (adjustMode === "single" ? !adjustMemberId : selectedBulkMemberIds.length===0) && ui("Select at least one member."),
                    !adjustTypeId && ui("Choose a point type."),
                    invalidSeedExpiry && ui("Choose an expiry date that has not passed."),
                    adjustReason.trim().length<5 && ui("Enter a meaningful reason of at least 5 characters."),
                    (adjustAmountIsDecimal || !Number.isInteger(Number(adjustAmount)) || Number(adjustAmount)<=0) && ui("Enter a positive whole number for Amount."),
                    adjustMode === "bulk" && Boolean(pendingBulk) && ui("Resume the saved Bulk Seed before starting another operation."),
                  ].filter(Boolean).join(" ")}
                  disabled={
                    (adjustMode === "single" ? !adjustMemberId : selectedBulkMemberIds.length === 0) ||
                    !adjustTypeId ||
                    adjustReason.trim().length < 5 ||
                    invalidSeedExpiry || adjustAmountIsDecimal ||
                    !Number.isInteger(Number(adjustAmount)) ||
                    Number(adjustAmount) <= 0 ||
                    adjust.isPending || bulkAdjust.isPending || (adjustMode === "bulk" && Boolean(pendingBulk))
                  }
                  onClick={() => {
                    const signature = JSON.stringify([adjustMode, selectedBulkMemberIds, adjustMemberId, adjustTypeId, seedDirection, adjustAmount, seedExpiryDate, adjustReason]);
                    if (seedConfirmation.current !== signature) {
                      const confirmation = adjustMode === "bulk"
                        ? `${ui("Seed this amount to the selected member wallets?")} ${Math.abs(Number(adjustAmount)).toLocaleString()} · ${selectedBulkMemberIds.length} ${ui("members")}`
                        : ui(seedDirection === "REMOVE"
                          ? "Remove this amount from the selected wallet? Removed credits are not returned to the bank."
                          : "Seed this amount from the company bank to the selected wallet?");
                      if (!window.confirm(confirmation)) return;
                      seedConfirmation.current = signature;
                    }
                    if (adjustMode === "bulk") bulkAdjust.mutate();
                    else adjust.mutate();
                  }}
                >{ui(adjustMode === "bulk" ? "Bulk Seed" : "Apply Seed")}</Button>
              </CardContent>
            </Card>
          )}
        </div>
      {section === "wallets" && canAdjustWallets && pendingBulk && <Card><CardContent className="space-y-2 pt-5">
        <p>{ui("An unfinished Bulk Seed is saved.")} {pendingBulk.input.memberIds.length} {ui("members")} · {pendingBulk.input.amount}</p>
        <p className="text-sm text-muted-foreground">{ui("Resume uses the original recipients, amount and reason, even after reloading.")}</p>
        <Button disabled={bulkAdjust.isPending} onClick={() => bulkAdjust.mutate()}>{ui("Resume Bulk Seed")}</Button>
      </CardContent></Card>}
      {section === "wallets" && bulkSeedReport && <Card><CardContent className="space-y-2 pt-5">
        <p>{ui("Seed progress")}: {bulkSeedReport.successRows}/{bulkSeedReport.totalRows} · {ui("Failed")}: {bulkSeedReport.failedRows}</p>
        {bulkSeedReport.failedRows > 0 && <div className="max-h-52 overflow-auto text-sm" role="alert">{bulkSeedReport.report.filter((row) => row.status === "failed").map((row) => <p key={row.memberId}>{bulkMemberLabels[row.memberId] ?? row.memberId}: {String(i18n.t(`errors.${row.error ?? "UNKNOWN"}`, { defaultValue: row.error ?? ui("Failed") }))}</p>)}</div>}
      </CardContent></Card>}
        </PageTab>
      )}

      {section === "wallets" && canAdjustWallets && <PageTab value="import"><SeedImport /></PageTab>}

      {section === "ledger" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History />{ui("Unified ledger")}</CardTitle>
            <CardDescription>{ui("Filter the immutable signed transaction stream across all point types.")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-6">
              <Field
                id="ledger-source"
                label={ui("Ledger type")}
                help={ui("Choose member wallet entries or bank funding transactions.")}
              >
                <select
                  id="ledger-source"
                  className={selectClass}
                  value={ledgerSource}
                  onChange={(event) => {
                    setLedgerSource(event.target.value as LedgerSource);
                    setLedgerAction("");
                    setLedgerPage(1);
                  }}
                >
                  <option value="wallet">{ui("Member wallet")}</option>
                  {canBankView && <option value="bank">{ui("Bank funding")}</option>}
                </select>
              </Field>
              <Field id="ledger-type" label={ui("Point type")} help={ui("Limit results to one wallet type.")}>
                <select
                  id="ledger-type"
                  className={selectClass}
                  value={ledgerTypeId}
                  onChange={(event) => {
                    setLedgerTypeId(event.target.value);
                    setLedgerPage(1);
                  }}
                >
                  <option value="">{ui("All types")}</option>
                  {(pointTypes.data ?? []).map((type) => (
                    <option key={type.id} value={type.id}>
                      {type.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="ledger-direction" label={ui("Direction")} help={ui("Filter transactions that increase or decrease points.")}>
                <select
                  id="ledger-direction"
                  className={selectClass}
                  value={ledgerDirection}
                  onChange={(event) => {
                    setLedgerDirection(event.target.value as "" | "increase" | "decrease");
                    setLedgerPage(1);
                  }}
                >
                  <option value="">{ui("All directions")}</option>
                  <option value="increase">{ui("Increase")}</option>
                  <option value="decrease">{ui("Decrease")}</option>
                </select>
              </Field>
              {ledgerSource === "wallet" && (
                <Field id="ledger-member" label={ui("Member name, email or ID")} help={ui("Limit results to one member.")}>
                  <Input
                    id="ledger-member"
                    value={ledgerMemberId}
                    onChange={(event) => {
                      setLedgerMemberId(event.target.value);
                      setLedgerPage(1);
                    }}
                  />
                </Field>
              )}
              {ledgerSource === "wallet" && <>
                <Field id="ledger-department" label={ui("Department")} help={ui("Match the member's department.")}>
                  <Input id="ledger-department" value={ledgerDepartment} onChange={(event) => { setLedgerDepartment(event.target.value); setLedgerPage(1); }} />
                </Field>
                <Field id="ledger-category" label={ui("Category")} help={ui("Filter recognition by category.")}>
                  <select id="ledger-category" className={selectClass} value={ledgerCategory} onChange={(event) => { setLedgerCategory(event.target.value); setLedgerPage(1); }}>
                    <option value="">{ui("All categories")}</option>{(categories.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </Field>
                <Field id="ledger-min" label={ui("Minimum credits")} help={ui("The credit amount, regardless of increase or decrease.")}>
                  <Input id="ledger-min" inputMode="numeric" value={ledgerMinAmount} onChange={(event) => { setLedgerMinAmount(event.target.value); setLedgerPage(1); }} />
                </Field>
                <Field id="ledger-max" label={ui("Maximum credits")} help={ui("The credit amount, regardless of increase or decrease.")}>
                  <Input id="ledger-max" inputMode="numeric" value={ledgerMaxAmount} onChange={(event) => { setLedgerMaxAmount(event.target.value); setLedgerPage(1); }} />
                </Field>
              </>}
              <Field
                id="ledger-action"
                label={ledgerSource === "bank" ? ui("Transaction type") : ui("Action")}
                help={
                  ledgerSource === "bank"
                    ? ui("Exact bank transaction type such as ISSUANCE, ALLOCATION or RETURN.")
                    : ui("Exact ledger action such as EARN, GIVE_IN, REDEEM or EXPIRY.")
                }
              >
                <Input
                  id="ledger-action"
                  list="ledger-action-options"
                  value={ledgerAction}
                  onChange={(event) => {
                    setLedgerAction(event.target.value.toUpperCase());
                    setLedgerPage(1);
                  }}
                />
                <datalist id="ledger-action-options">{(ledgerSource === "bank"
                  ? ["ISSUANCE", "ALLOCATION", "AUTO_ISSUANCE", "GIVE_ALLOCATION", "RETURN", "PROJECT_FUNDING", "PROJECT_RETURN", "CORRECTION"]
                  : ["EARN", "GRANT", "ADJUSTMENT", "GIVE_IN", "GIVE_OUT", "GIVE_ALLOWANCE_OUT", "REDEEM", "EXCHANGE", "REVERSAL", "EXPIRATION", "EXPIRATION_RESET", "CLEARANCE"]
                ).map((action) => <option key={action} value={action}>{ledgerSource === "bank" ? bankTransactionTypeLabel(action) : ui(action)}</option>)}</datalist>
              </Field>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <div><Label htmlFor="ledger-from">{ui("From date")}</Label><Input id="ledger-from" type="date" value={ledgerFrom} onChange={(event) => { setLedgerFrom(event.target.value); setLedgerPage(1); }} /></div>
              <div><Label htmlFor="ledger-to">{ui("To date")}</Label><Input id="ledger-to" type="date" value={ledgerTo} onChange={(event) => { setLedgerTo(event.target.value); setLedgerPage(1); }} /></div>
              <Button variant="outline" onClick={() => { setLedgerTypeId(""); setLedgerMemberId(""); setLedgerAction(""); setLedgerDirection(""); setLedgerFrom(""); setLedgerTo(""); setLedgerDepartment(""); setLedgerMinAmount(""); setLedgerMaxAmount(""); setLedgerCategory(""); setLedgerPage(1); }}>{ui("Clear filters")}</Button>
              <Button variant="outline" disabled={invalidLedgerDates || (ledgerSource === "wallet" && invalidLedgerAmounts) || ledger.isFetching} onClick={() => void ledger.refetch()}>{ui("Refresh")}</Button>
            </div>
            {invalidLedgerDates && <p role="alert" className="text-sm text-destructive">{ui("End date must be on or after start date")}</p>}
            {ledgerSource === "wallet" && invalidLedgerAmounts && <p role="alert" className="text-sm text-destructive">{ui("Enter whole credits; the maximum must be at least the minimum.")}</p>}
            {ledger.isError && <p role="alert" className="text-sm text-destructive">{ui("Unable to load ledger. Please try again.")}</p>}
            {ledger.isLoading && <p className="text-sm text-muted-foreground">{ui("Loading…")}</p>}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="p-2">{ui("Date")}</th>
                    <th className="p-2">{ui("Actor")}</th>
                    <th className="p-2">{ui("Action type")}</th>
                    <th className="p-2">{ui("Target employee")}</th>
                    <th className="p-2">{ui("Target employee email")}</th>
                    <th className="p-2">{ui("Reason")}</th>
                    <th className="p-2">{ui("Type")}</th>
                    <th className="p-2">{ui("Transaction details")}</th>
                    <th className="p-2 text-right">{ui("Balance before")}</th>
                    <th className="p-2 text-right">{ui("Amount")}</th>
                    <th className="p-2 text-right">{ui("Balance")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(!invalidLedgerDates && !ledger.isError ? ledger.data?.items ?? [] : []).map((item) => (
                    <tr key={item.id} className="border-b">
                      <td className="p-2 text-xs">{new Date(item.createdAt).toLocaleString()}</td>
                      <td className="p-2">
                        {actorLabel(item)}
                      </td>
                      <td className="p-2">
                        {isBankTransaction(item) ? bankTransactionTypeLabel(item.type) : ui(item.action)}
                      </td>
                      <td className="p-2">
                        {isBankTransaction(item) ? ui("Bank") : displayName(item.member)}
                      </td>
                      <td className="p-2 text-sm text-muted-foreground">
                        {isBankTransaction(item) ? "—" : item.member?.email ?? "—"}
                      </td>
                      <td className="p-2 text-sm">{transactionReasonLabel(item)}</td>
                      <td className="p-2">{ledgerSource === "bank" && ["ISSUANCE", "CORRECTION", "CYCLE_CLEAR", "BANK_CONSOLIDATION"].includes((item as BankTransaction).type) ? ui("Total credits") : item.pointType.code}</td>
                      <td className="min-w-48 p-2 text-xs">
                        {!isBankTransaction(item) && <p>{transactionSourceLabel(item)}</p>}
                        <details className="mt-1"><summary className="cursor-pointer text-muted-foreground">{ui("Transaction details")}</summary>
                          <dl className="mt-2 space-y-2 break-all">
                            <div><dt>{ui("Transaction ID")}</dt><dd>{item.id}</dd></div>
                            <div><dt>{ui("Actor ID")}</dt><dd>{item.actorId ?? "—"}</dd></div>
                            <div><dt>{ui("Reason")}</dt><dd>{transactionReasonLabel(item)}</dd></div>
                            {isBankTransaction(item) ? <div><dt>{ui("Bank cycle")}</dt><dd>{item.cycle ? `${formatAdminDate(item.cycle.startsAt)} – ${formatAdminDate(item.cycle.endsAt)} · ${ui(item.cycle.status)}` : "—"}</dd></div> : <>
                              <div><dt>{ui("Source")}</dt><dd>{item.source ?? "—"}</dd></div>
                              <div><dt>{ui("Exchange request ID")}</dt><dd>{item.exchangeRequestId ?? "—"}</dd></div>
                              <div><dt>{ui("Reversal of transaction")}</dt><dd>{item.reversedFromId ?? "—"}</dd></div>
                              <div><dt>{ui("Reversed by transaction")}</dt><dd>{item.reversedById ?? "—"}</dd></div>
                              <div><dt>{ui("Counterparty")}</dt><dd>{item.counterparty ? `${displayName(item.counterparty)} · ${item.counterparty.email ?? ""}` : "—"}</dd></div>
                              <div><dt>{ui("Category")}</dt><dd>{item.categoryRef?.name ?? "—"}</dd></div>
                              <div><dt>{ui("Message")}</dt><dd>{item.message ?? "—"}</dd></div>
                              <div><dt>{ui("Expires at")}</dt><dd>{item.expiresAt ? new Date(item.expiresAt).toLocaleString() : "—"}</dd></div>
                            </>}
                          </dl>
                        </details>
                      </td>
                      <td className="p-2 text-right">{(item.balanceAfter - item.amount).toLocaleString()}</td>
                      <td
                        className={`p-2 text-right font-semibold ${item.amount >= 0 ? "text-green-600" : "text-red-600"}`}
                      >
                        {item.amount > 0 ? "+" : ""}
                        {item.amount.toLocaleString()}
                      </td>
                      <td className="p-2 text-right">{item.balanceAfter.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!ledger.isLoading && !ledger.isError && !invalidLedgerDates && !ledger.data?.items.length && <p className="text-sm text-muted-foreground">{ui("No transactions match these filters.")}</p>}
            <div className="flex items-center justify-end gap-2">
              <span className="mr-auto text-xs text-muted-foreground">{ui("Page")} {ledgerPage} / {Math.max(1, ledger.data?.totalPages ?? 1)} · {ledger.data?.total ?? 0} {ui("transactions")}</span>
              <Button
                size="sm"
                variant="outline"
                disabled={ledgerPage <= 1}
                onClick={() => {
                  setLedgerPage((page) => page - 1);
                }}
              >{ui("Previous")}</Button>
              <Button
                size="sm"
                variant="outline"
                disabled={ledgerPage >= (ledger.data?.totalPages ?? 1)}
                onClick={() => {
                  setLedgerPage((page) => page + 1);
                }}
              >{ui("Next")}</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {section === "exchange" && (
        <div className="space-y-5">
          <Card hidden={exchangeTab !== "rates"}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ArrowRightLeft />{ui("Exchange rates")}</CardTitle>
              <CardDescription>
                {ui("Saving creates a version and deactivates only the prior rate for the same payout type.")}
                {" "}{ui("Configure the voucher face value and exact credits required. Members exchange immediately without approval.")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {canExchangeManage && <>
              {sourceRate && (
                <div className="rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
                  {ui("Editing from")} {sourceRate.pointType.name} · {sourceRate.payoutType} · v
                  {sourceRate.version}. {ui("The original version remains unchanged for accounting history.")}
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field
                  id="rate-type"
                  label={ui("Point type")}
                  help={ui("Exchange-enabled point type for this rate.")}
                >
                  <select
                    id="rate-type"
                    className={selectClass}
                    value={rateTypeId}
                    onChange={(event) => {
                      const id = event.target.value;
                      setRateTypeId(id);
                      if (!activeTypes.find((type) => type.id === id)?.cashEligible)
                        setRatePayout("NON_CASH");
                    }}
                  >
                    {activeTypes
                      .filter((type) => type.exchangeable)
                      .map((type) => (
                        <option key={type.id} value={type.id}>
                          {type.name}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field
                  id="rate-payout"
                  label={ui("Payout type")}
                  help={ui("Cash is available only when the selected type permits cash exchange.")}
                >
                  <select
                    id="rate-payout"
                    className={selectClass}
                    value={ratePayout}
                    onChange={(event) => {
                      setRatePayout(event.target.value as "CASH" | "NON_CASH");
                    }}
                  >
                    <option value="NON_CASH">{ui("Non-cash")}</option>
                    <option
                      value="CASH"
                      disabled={!activeTypes.find((type) => type.id === rateTypeId)?.cashEligible}
                    >{ui("Cash")}</option>
                  </select>
                </Field>
                <Field id="voucher-face-value" label={ui("Voucher value")} help={ui("Value of one voucher in the selected currency, configured by Super Admin.")}><Input id="voucher-face-value" type="number" min="1" step="1" value={voucherValue} onChange={(event) => setVoucherValue(event.target.value)} /></Field>
                <Field id="voucher-credit-cost" label={ui("Credits per voucher")} help={ui("Exact whole credit cost of one voucher, configured by Super Admin.")}><Input id="voucher-credit-cost" type="number" min="1" step="1" value={voucherCost} onChange={(event) => setVoucherCost(event.target.value)} /></Field>
                <Field id="rate-currency" label={ui("Currency")} help={ui("Three-letter ISO currency code.")}>
                  <Input
                    id="rate-currency"
                    maxLength={3}
                    value={rateCurrency}
                    onChange={(event) => {
                      setRateCurrency(event.target.value.toUpperCase());
                    }}
                  />
                </Field>
                <Field
                  id="rate-mechanism"
                  label={ui("Payout mechanism")}
                  help={ui("Operational method such as payroll, gift card or bank transfer.")}
                >
                  <Input
                    id="rate-mechanism"
                    value={rateMechanism}
                    onChange={(event) => {
                      setRateMechanism(event.target.value);
                    }}
                  />
                </Field>
                <Field
                  id="rate-expiry-mode"
                  label={ui("Rate expiry")}
                  help={ui("Choose whether this rate stays active until replaced or expires on a specific date.")}
                >
                  <select
                    id="rate-expiry-mode"
                    className={selectClass}
                    value={rateExpiryMode}
                    onChange={(event) => {
                      setRateExpiryMode(event.target.value as "NEVER" | "DATE");
                    }}
                  >
                    <option value="NEVER">{ui("No expiry")}</option>
                    <option value="DATE">{ui("Specific expiry date")}</option>
                  </select>
                </Field>
                {rateExpiryMode === "DATE" && (
                  <Field
                    id="rate-expiry-date"
                    label={ui("Expiry date")}
                    help={ui("The rate remains available through the selected date in your local time zone.")}
                  >
                    <Input
                      id="rate-expiry-date"
                      type="date"
                      value={rateExpiryDate}
                      onChange={(event) => {
                        setRateExpiryDate(event.target.value);
                      }}
                    />
                  </Field>
                )}
                <Field
                  id="rate-limit-mode"
                  label={ui("Cumulative exchange limit")}
                  help={ui("This optional member limit does not set an expiry date for the rate.")}
                >
                  <select
                    id="rate-limit-mode"
                    className={selectClass}
                    value={rateLimitMode}
                    onChange={(event) => {
                      setRateLimitMode(event.target.value as "NONE" | "ROLLING");
                    }}
                  >
                    <option value="NONE">{ui("No cumulative limit")}</option>
                    <option value="ROLLING">{ui("Limit over a rolling period")}</option>
                  </select>
                </Field>
                {rateLimitMode === "ROLLING" && (
                  <Field
                    id="rate-period-limit"
                    label={ui("Maximum points per member")}
                    help={ui("Maximum total for each member, point type and payout type during the rolling period. Requests using earlier rate versions also count.")}
                  >
                    <Input
                      id="rate-period-limit"
                      type="number"
                      min="1"
                      value={ratePeriodLimit}
                      onChange={(event) => {
                        setRatePeriodLimit(event.target.value);
                      }}
                    />
                  </Field>
                )}
                {rateLimitMode === "ROLLING" && (
                  <Field
                    id="rate-period-days"
                    label={ui("Rolling limit window (days)")}
                    help={ui("Only used to calculate the cumulative member limit; it is not a rate expiry date.")}
                  >
                    <Input
                      id="rate-period-days"
                      type="number"
                      min="1"
                      max="3660"
                      value={ratePeriodDays}
                      onChange={(event) => {
                        setRatePeriodDays(event.target.value);
                      }}
                    />
                  </Field>
                )}
              </div>
              {(containsDecimalSeparator(voucherCost) || containsDecimalSeparator(voucherValue)) && <p role="alert" className="text-sm text-destructive">{ui("Decimals and commas are not allowed. Enter a whole number.")}</p>}
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={
                    !rateTypeId ||
                    !rateMechanism ||
                    !Number.isSafeInteger(Number(voucherCost)) || Number(voucherCost) <= 0 ||
                    !Number.isSafeInteger(Number(voucherValue)) || Number(voucherValue) <= 0 ||
                    containsDecimalSeparator(voucherCost) || containsDecimalSeparator(voucherValue) ||
                    (rateExpiryMode === "DATE" &&
                      (!rateExpiryDate ||
                        !Number.isFinite(new Date(`${rateExpiryDate}T23:59:59.999`).getTime()) ||
                        new Date(`${rateExpiryDate}T23:59:59.999`).getTime() <= Date.now())) ||
                    (rateLimitMode === "ROLLING" &&
                      (!Number.isInteger(Number(ratePeriodLimit)) || Number(ratePeriodLimit) <= 0 ||
                        !Number.isInteger(Number(ratePeriodDays)) || Number(ratePeriodDays) < 1 || Number(ratePeriodDays) > 3660)) ||
                    createRate.isPending
                  }
                  onClick={() => {
                    createRate.mutate();
                  }}
                >
                  {sourceRate ? ui("Save as new rate version") : ui("Activate new rate version")}
                </Button>
                {sourceRate && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setSourceRate(null);
                    }}
                  >{ui("Cancel editing")}</Button>
                )}
              </div>
              </>}
              <div className="space-y-2">
                {(rates.data ?? []).map((rate) => (
                  <div
                    key={rate.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm ${rate.isActive && (!rate.expiresAt || new Date(rate.expiresAt).getTime() > Date.now()) ? "" : "bg-muted/40 text-muted-foreground"}`}
                  >
                    <div>
                      <span>
                        {rate.pointType.name} · {rate.payoutType === "CASH" ? ui("Cash") : ui("Non-cash")} · v{rate.version}
                      </span>
                      <span className="ml-2 rounded-full border px-2 py-0.5 text-xs">
                        {rate.isActive
                          ? rate.expiresAt && new Date(rate.expiresAt).getTime() <= Date.now()
                            ? ui("Expired")
                            : ui("Active")
                          : ui("Historical")}
                      </span>
                      <p className="mt-1 text-xs">
                        {(rate.valueMinorPerPoint / 100).toFixed(2)} {rate.currency} / {rate.pointType.unitLabel} · {rate.payoutMechanism}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {rate.expiresAt
                          ? `${ui("Expires")}: ${new Date(rate.expiresAt).toLocaleDateString()}`
                          : ui("No expiry")}
                        {" · "}
                        {rate.periodLimitPoints == null
                          ? ui("No cumulative limit")
                          : `${ui("Maximum points per member")}: ${rate.periodLimitPoints.toLocaleString()} / ${rate.periodDays} ${ui("days")}`}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">{ui("Created by")}: {rate.createdBy ? `${rate.createdBy.name}${rate.createdBy.email ? ` · ${rate.createdBy.email}` : ""}` : ui("System / legacy")}</p>
                    </div>
                    {canExchangeManage && <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        editRateAsNewVersion(rate);
                      }}
                    >
                      <Pencil className="h-4 w-4" />{ui("Edit as new version")}</Button>}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card hidden={exchangeTab !== "requests"}>
            <CardHeader>
              <CardTitle>{ui("Legacy exchange history")}</CardTitle>
              <CardDescription>{ui("Read-only historical Exchange records retained for accounting. New reward redemptions are managed in The Collection.")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="w-full sm:w-60">
                  <Label htmlFor="exchange-status">{ui("Status")}</Label>
                  <select id="exchange-status" className={`${selectClass} mt-1.5`} value={exchangeStatus} onChange={(event) => { setExchangeStatus(event.target.value); setExchangePage(1); }}>
                    <option value="">{ui("All statuses")}</option>
                    <option value="PENDING">{ui("Pending")}</option>
                    <option value="APPROVED">{ui("Approved")}</option>
                    <option value="COMPLETED">{ui("Completed")}</option>
                    <option value="CANCELLED">{ui("Cancelled")}</option>
                    <option value="REJECTED">{ui("Rejected")}</option>
                  </select>
                </div>
                <Button variant="outline" disabled={requests.isFetching} onClick={() => void requests.refetch()}>{ui("Refresh")}</Button>
              </div>
              {requests.isLoading && <p className="text-sm text-muted-foreground">{ui("Loading...")}</p>}
              {requests.isError && <p role="alert" className="text-sm text-destructive">{ui("Failed to load data. Please try again.")}</p>}
              {(requests.data?.items ?? []).map((item) => (
                <div key={item.id} className="rounded-lg border p-4 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 break-words">
                      <strong>{item.documentNumber}</strong>
                      <p className="mt-1">{displayName(item.member)}</p>
                      {item.member?.email && <p className="text-xs text-muted-foreground">{item.member.email}</p>}
                    </div>
                    <span className="rounded-full border bg-muted/40 px-2.5 py-1 text-xs font-medium">{ui(({ PENDING: "Pending", APPROVED: "Awaiting completion", COMPLETED: "Completed", CANCELLED: "Cancelled", REJECTED: "Rejected" } as Record<string, string>)[item.status] ?? item.status)}</span>
                  </div>
                  <div className="mt-3 grid gap-2 break-words text-muted-foreground sm:grid-cols-2">
                    <p>
                      {ui("Debit:")} {item.amount.toLocaleString()} {item.pointType.unitLabel}
                    </p>
                    <p>
                      {ui("Document value:")} {(item.valueMinor / 100).toLocaleString()} {item.currency}
                    </p>
                    <p>
                      {ui("Rate snapshot:")} v{item.exchangeRate.version} ·{" "}
                      {(item.exchangeRate.valueMinorPerPoint / 100).toFixed(2)} {item.currency}/
                      {item.pointType.unitLabel}
                    </p>
                    <p>
                      {ui("Method:")} {item.payoutType === "CASH" ? ui("Cash") : ui("Non-cash")} · {item.payoutMechanism}
                    </p>
                    <p>{ui("Requested:")} {new Date(item.requestedAt).toLocaleString()}</p>
                    {item.completedAt && (
                      <p>
                        {ui("Completed:")} {new Date(item.completedAt).toLocaleString()} ·{" "}
                        {isAutomaticExchangeCompletion(item.completionReference, item.approvalRequest)
                          ? ui("Automatic exchange")
                          : exchangeAdminLabel(item.completedByAdmin)}
                      </p>
                    )}
                    {item.completionReference && !isAutomaticExchangeCompletion(item.completionReference, item.approvalRequest) && <p>{ui("Reference:")} {item.completionReference}</p>}
                  </div>
                  {item.completionNote && (
                    <p className="mt-2 whitespace-pre-wrap break-words">{ui("Completion note:")} {exchangeCompletionNote(item.completionNote)}</p>
                  )}
                  {item.cancellationReason && (
                    <p className="mt-2 text-destructive">{ui("Cancellation:")} {item.cancellationReason}</p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    {item.status === "APPROVED" && canExchangeComplete && (
                      <Button
                        size="sm"
                        disabled={transitionExchange.isPending}
                        onClick={() => {
                          transitionExchange.mutate({ id: item.id, action: "complete" });
                        }}
                      >{ui("Mark completed")}</Button>
                    )}
                    {["PENDING", "APPROVED"].includes(item.status) && canExchangeManage && (
                      <Button
                        size="sm"
                        disabled={transitionExchange.isPending}
                        variant="outline"
                        onClick={() => {
                          transitionExchange.mutate({ id: item.id, action: "cancel" });
                        }}
                      >{ui("Cancel & refund")}</Button>
                    )}
                  </div>
                </div>
              ))}
              {!requests.isLoading && !requests.isError && (requests.data?.items ?? []).length === 0 && (
                <p className="text-sm text-muted-foreground">{ui("No exchange requests.")}</p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <span className="text-sm text-muted-foreground">{ui("Page")} {exchangePage} · {requests.data?.total ?? 0} {ui("Exchange vouchers")}</span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={exchangePage === 1 || requests.isFetching} onClick={() => setExchangePage((page) => page - 1)}>{ui("Previous")}</Button>
                  <Button variant="outline" size="sm" disabled={requests.isFetching || exchangePage * 20 >= (requests.data?.total ?? 0)} onClick={() => setExchangePage((page) => page + 1)}>{ui("Next")}</Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {(section === "banks" || section === "categories") && (
        <div className="grid gap-6">
          {section === "banks" && (
            <PageTab value="history"><Card>
              <CardHeader>
                <CardTitle>{ui("Bank cycle history")}</CardTitle>
                <CardDescription>{ui("Review the cycles created above, inspect their activity, and close an active cycle when needed.")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {cycles.isLoading && <p role="status" className="text-sm text-muted-foreground">{ui("Loading bank cycle history…")}</p>}
                {cycles.isError && (
                  <div role="alert" className="flex flex-wrap items-center gap-3 rounded-md border border-destructive/50 p-3 text-sm">
                    <p className="flex-1">{ui("Unable to load bank cycle history.")}</p>
                    <Button type="button" size="sm" variant="outline" onClick={() => void cycles.refetch()}>{ui("Retry")}</Button>
                  </div>
                )}
                {!cycles.isLoading && !cycles.isError && !(cycles.data?.length) && (
                  <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">{ui("No bank cycles yet. Create a cycle above, then fund the company bank.")}</p>
                )}
                {!cycles.isLoading && !cycles.isError && Boolean(cycles.data?.length) && <div className="space-y-2">
                  {(cycles.data ?? []).map((cycle) => {
                    return (
                      <div key={cycle.id} className="overflow-hidden rounded-md border text-sm">
                        <div className="space-y-3 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="font-medium">{ui("Total cycle bank")} · {formatCompanyDate(cycle.startsAt)}–{formatCompanyDate(new Date(new Date(cycle.endsAt).getTime() - (cycle.endsAt.includes("T17:00:00.000Z") ? 1 : 0)))}</p>
                              <p className="text-xs text-muted-foreground">{ui("Cycle timezone")}: {cycle.repeatTimezone}</p>
                              <p className="text-xs text-muted-foreground">{ui(cycle.status)} · {ui("Clear bank when cycle closes")}</p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setSelectedCycleId(cycle.id);
                                  setCycleDetailPage(1);
                                }}
                              >{ui("View details")}</Button>
                              {cycle.status === "OPEN" && canBankManage && (<>
                                {cycle.repeatIntervalMonths > 0 && <Button size="sm" variant="outline" disabled={stopCycleRepeat.isPending} onClick={() => { if (window.confirm(ui("Stop creating future cycles after this cycle ends?"))) stopCycleRepeat.mutate(cycle.id); }}>{ui("Stop repeating")}</Button>}
                                <Button size="sm" variant="outline" onClick={() => { if (window.confirm(ui("Closing this cycle will clear the remaining bank balance. Continue?"))) clearCycle.mutate(cycle.id); }}>
                                  {ui("Close cycle")}
                                </Button>
                              </>)}
                            </div>
                          </div>
                          {cycle.repeatIntervalMonths > 0 && <p className="text-xs text-muted-foreground">{ui("Repeats every")} {cycle.repeatIntervalMonths} {ui("months")}</p>}
                          <div className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-3">
                            <p>{ui("Opening balance")}: <span className="font-medium">{cycle.opening.toLocaleString()}</span></p>
                            <p>{ui("Allocated")}: <span className="font-medium">{cycle.allocated.toLocaleString()}</span></p>
                            {cycle.status === "CLEARED" && <p>{ui("Closing balance")}: <span className="font-medium">{cycle.closing.toLocaleString()}</span></p>}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>}
              </CardContent>
            </Card></PageTab>
          )}

          <Dialog
            open={Boolean(selectedCycleId)}
            onOpenChange={(open) => {
              if (!open) setSelectedCycleId(null);
            }}
          >
            <DialogContent className="max-h-[85vh] max-w-5xl overflow-y-auto">
              <DialogHeader className="pr-8">
                <DialogTitle>
                  {cycleDetailData
                    ? ui("Total cycle bank")
                    : ui("Bank cycle details")}
                </DialogTitle>
                <DialogDescription>
                  {cycleDetailData
                    ? `${formatAdminDate(cycleDetailData.startsAt)}–${formatAdminDate(cycleDetailData.endsAt)}`
                    : ui("Cycle details and transactions.")}
                </DialogDescription>
              </DialogHeader>

              {cycleDetail.isError ? (
                <p role="alert" className="text-sm text-destructive">{cycleDetail.error.message}</p>
              ) : cycleDetail.isLoading || !cycleDetailData ? (
                <p className="py-8 text-center text-sm text-muted-foreground">{ui("Loading…")}</p>
              ) : (
                <div className="space-y-5">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="rounded-md border p-3">
                      <p className="text-xs text-muted-foreground">{ui("Status")}</p>
                      <p className="mt-1 font-medium">{ui(cycleDetailData.status)}</p>
                    </div>
                    <div className="rounded-md border p-3">
                      <p className="text-xs text-muted-foreground">{ui("Opening balance")}</p>
                      <p className="mt-1 font-medium">{cycleDetailData.opening.toLocaleString()} {ui("credits")}</p>
                    </div>
                    <div className="rounded-md border p-3">
                      <p className="text-xs text-muted-foreground">{ui("Allocated")}</p>
                      <p className="mt-1 font-medium">{cycleDetailData.allocated.toLocaleString()} {ui("credits")}</p>
                    </div>
                    {cycleDetailData.status === "CLEARED" && (
                      <div className="rounded-md border p-3">
                        <p className="text-xs text-muted-foreground">{ui("Closing balance")}</p>
                        <p className="mt-1 font-medium">{cycleDetailData.closing.toLocaleString()} {ui("credits")}</p>
                      </div>
                    )}
                  </div>

                  <div className="grid gap-x-6 gap-y-3 rounded-md border p-4 text-sm sm:grid-cols-2">
                    <p><strong>{ui("Opened by")}:</strong> {cycleDetailData.createdBy ? `${cycleDetailData.createdBy.name}${cycleDetailData.createdBy.email ? ` · ${cycleDetailData.createdBy.email}` : ""}` : ui("System / legacy")}</p>
                    <p><strong>{ui("Opened at")}:</strong> {formatAdminDate(cycleDetailData.createdAt, true)}</p>
                    {cycleDetailData.note && <p><strong>{ui("Opening note")}:</strong> {cycleDetailData.note}</p>}
                    {cycleDetailData.status === "CLEARED" && <p><strong>{ui("Closed by")}:</strong> {cycleDetailData.closedBy ? `${cycleDetailData.closedBy.name}${cycleDetailData.closedBy.email ? ` · ${cycleDetailData.closedBy.email}` : ""}` : ui("System / legacy")}</p>}
                    {cycleDetailData.status === "CLEARED" && cycleDetailData.clearedAt && <p><strong>{ui("Closed at")}:</strong> {formatAdminDate(cycleDetailData.clearedAt, true)}</p>}
                    {cycleDetailData.status === "CLEARED" && <p className="sm:col-span-2"><strong>{ui("Closing reason")}:</strong> {cycleDetailData.clearReason || ui("No closing reason recorded.")}</p>}
                  </div>

                  <section className="space-y-3">
                    <div>
                      <h3 className="font-semibold">{ui("Cycle transactions")}</h3>
                      <p className="text-sm text-muted-foreground">{cycleDetailData.transactions.total} {ui("transactions")}</p>
                    </div>
                    {cycleDetailData.transactions.items.length > 0 ? (
                      <div className="max-h-[35vh] space-y-2 overflow-y-auto rounded-md border p-2">
                        {cycleDetailData.transactions.items.map((transaction) => (
                          <div key={transaction.id} className="grid gap-1 rounded-md border bg-background p-3 text-xs sm:grid-cols-[1fr_auto]">
                            <div className="min-w-0">
                              <p className="font-medium">{bankTransactionTypeLabel(transaction.type)} · {formatAdminDate(transaction.createdAt, true)}</p>
                              <p className="mt-1 break-words text-muted-foreground">{ui("Reason:")} {transaction.reason || "—"}</p>
                              <p className="mt-1 text-muted-foreground">{ui("Actor:")} {transaction.actor?.name ?? transaction.actorId}{transaction.actor?.email ? ` · ${transaction.actor.email}` : ""}</p>
                            </div>
                            <div className="text-left sm:text-right">
                              <p className="font-semibold">{transaction.amount > 0 ? "+" : ""}{transaction.amount.toLocaleString()} {ui("credits")}</p>
                              <p className="mt-1 text-muted-foreground">{ui("Bank balance after")}: {transaction.balanceAfter.toLocaleString()}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">{ui("No bank transactions are linked to this cycle.")}</p>
                    )}
                    <div className="flex items-center justify-between">
                      <Button size="sm" variant="outline" disabled={cycleDetailPage <= 1} onClick={() => setCycleDetailPage((page) => page - 1)}>{ui("Previous")}</Button>
                      <span className="text-xs text-muted-foreground">{ui("Page")} {cycleDetailData.transactions.page} / {cycleTransactionPages} · {cycleDetailData.transactions.total} {ui("transactions")}</span>
                      <Button size="sm" variant="outline" disabled={cycleDetailPage >= cycleTransactionPages} onClick={() => setCycleDetailPage((page) => page + 1)}>{ui("Next")}</Button>
                    </div>
                  </section>
                </div>
              )}
            </DialogContent>
          </Dialog>

          {section === "categories" && (
            <Card>
              <CardHeader>
                <CardTitle>{ui("Recognition categories")}</CardTitle>
                <CardDescription>
                  {ui("Used for member recognition and reporting. Used categories are archived rather than deleted.")}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {canRecognitionManage && <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    id="category-name"
                    label={ui("Category name")}
                    help={ui("Short label displayed in the Portal Give form.")}
                  >
                    <Input
                      id="category-name"
                      value={categoryName}
                      onChange={(event) => {
                        setCategoryName(event.target.value);
                      }}
                    />
                  </Field>
                  <Field
                    id="category-description"
                    label={ui("Category description")}
                    help={ui("Explains when members should use this category.")}
                  >
                    <Input
                      id="category-description"
                      value={categoryDescription}
                      onChange={(event) => {
                        setCategoryDescription(event.target.value);
                      }}
                    />
                  </Field>
                </div>}
                {canRecognitionManage && <Button
                  disabled={!categoryName || createCategory.isPending}
                  onClick={() => {
                    createCategory.mutate();
                  }}
                >{ui("Create category")}</Button>}
                <div className="space-y-2">
                  {(categories.data ?? []).map((category) => (
                    <div
                      key={category.id}
                      className={`flex items-center justify-between rounded-md border p-3 text-sm ${category.isActive ? "" : "opacity-50"}`}
                    >
                      <span>
                        <strong>{category.name}</strong>
                        <span className="ml-2 text-muted-foreground">{category.description}</span>
                        <span className="ml-2 text-xs text-muted-foreground">{ui("Created by")}: {category.createdBy ? `${category.createdBy.name}${category.createdBy.email ? ` · ${category.createdBy.email}` : ""}` : ui("System / legacy")}</span>
                      </span>
                      {canRecognitionManage && <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            updateCategory.mutate({ category });
                          }}
                        >
                          {category.isActive ? ui("Deactivate") : ui("Activate")}
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            updateCategory.mutate({ category, remove: true });
                          }}
                        >{ui("Delete")}</Button>
                      </div>}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {section === "import" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Upload />{ui("Dynamic member import")}</CardTitle>
            <CardDescription>
              {ui("Import member profiles only. Email is the Portal login. To allocate or correct credits, use Bulk Seed import. Omitting status preserves the current member status.")}
            </CardDescription>
            <p className="text-xs text-muted-foreground">
              {ui("The importer detects the column header automatically, including files with a title row above it. The header row is not counted as a member row.")}
            </p>
            <p className="text-xs text-muted-foreground">
              {ui("Export selected members from Members to edit profile fields and re-import using memberId.")}
            </p>
            <p className="text-xs text-muted-foreground">
              {ui("Remove credit balance columns from exported member files before importing profiles.")}
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <section className="space-y-1">
              <h3 className="font-medium">{ui("1. Choose a member file")}</h3>
              <p className="text-sm text-muted-foreground">{ui("Import only applies selected profile fields. Credit and expiry columns are not accepted.")}</p>
            </section>
            <Field
              id="bulk-file"
              label={ui("CSV or XLSX file")}
              help={ui("CSV is read as text; XLSX is transmitted as base64 and parsed server-side.")}
            >
              <Input
                id="bulk-file"
                type="file"
                accept=".csv,.xlsx"
                disabled={bulkImport.isPending}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (file) readBulkFile(file, event.currentTarget);
                }}
              />
            </Field>
            {bulkFileReading && <p role="status" className="text-sm text-muted-foreground">{ui("Reading import file…")}</p>}
            {bulkFileError && <p role="alert" className="text-sm text-destructive">{bulkFileError}</p>}
            {importMemberFields.isError && (
              <div role="alert" className="flex flex-wrap items-center gap-3 rounded-md border border-destructive/50 p-3 text-sm">
                <p className="flex-1">{ui("Unable to load the available member fields.")}</p>
                <Button type="button" size="sm" variant="outline" onClick={() => void importMemberFields.refetch()}>{ui("Retry")}</Button>
              </div>
            )}
            <div className="space-y-3 rounded-md border p-4">
              <div>
                <p className="font-medium">{ui("2. Choose fields to import")}</p>
                <p className="text-xs text-muted-foreground">{ui("Email is required for a new member. Member ID can be used to update an existing member.")}</p>
              </div>
              {importMemberFields.isLoading && <p role="status" className="text-sm text-muted-foreground">{ui("Loading import fields…")}</p>}
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {importFieldOptions.map((option) => {
                  const checked = bulkSelectedFields.includes(option.key);
                  return (
                    <label key={option.key} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={option.mandatory || bulkImport.isPending || bulkFileReading}
                        onChange={(event) => {
                          const selected = event.target.checked;
                          setBulkSelectedFields((current) => {
                            if (selected) return [...current, option.key];
                            return current.filter((field) => field !== option.key);
                          });
                          bulkImport.reset();
                          setBulkResult(null);
                          setNotice(null);
                        }}
                      />
                      <span className="flex-1">{importFieldLabel(option.key, activeTypes, activeMemberFields)}</span>
                      {option.mandatory && <span className="text-xs font-medium text-muted-foreground">{ui("Mandatory")}</span>}
                    </label>
                  );
                })}
              </div>
            </div>
            {bulkFormat === "csv" && (
              <section className="space-y-2">
                <h3 className="font-medium">{ui("3. Review the CSV")}</h3>
                <Field
                  id="bulk-content"
                  label={ui("CSV content")}
                  help={ui("Editable member profile import preview. Use the email column for Portal login. Credits are imported separately through Bulk Seed.")}
                >
                  <Textarea
                    id="bulk-content"
                    className="min-h-40 font-mono text-xs"
                    value={bulkContent}
                    disabled={bulkFileReading || bulkImport.isPending}
                    onChange={(event) => {
                      setBulkContent(event.target.value);
                      setBulkResult(null);
                      setBulkFileError(null);
                      bulkImport.reset();
                      setNotice(null);
                    }}
                  />
                </Field>
              </section>
            )}
            {bulkFormat === "xlsx" && <p className="rounded-md border p-3 text-sm text-muted-foreground">{ui("XLSX content is parsed during import and cannot be previewed here. Check the spreadsheet before uploading it.")}</p>}
            <section className="space-y-2 border-t pt-4">
              <h3 className="font-medium">{ui("4. Apply the member import")}</h3>
              <p className="text-sm text-muted-foreground">{ui("Import applies selected member profile fields. Offboarding still clears the member wallets according to policy.")}</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" disabled={importMemberFields.isLoading || importMemberFields.isError} onClick={downloadImportTemplate}>
                  <Download />{ui("Download CSV template")}</Button>
                <Button
                  disabled={!bulkContent || bulkFileReading || bulkImport.isPending || Boolean(bulkFileError) || importMemberFields.isLoading || importMemberFields.isError}
                  onClick={() => {
                    if (!bulkImport.isError && !window.confirm(ui("Import these member profile updates now? Inactive status offboards the member and clears their remaining credits."))) return;
                    setBulkResult(null);
                    bulkImport.mutate();
                  }}
                >
                  <Upload />{ui("Import members")}</Button>
              </div>
            </section>
            {bulkResult && (
              <div className="rounded-md border p-3 text-sm">
                <p>
                  {bulkResult.status}: {bulkResult.successRows}/{bulkResult.totalRows} succeeded
                </p>
                {bulkResult.report
                  ?.filter((row) => row.status === "failed")
                  .map((row) => (
                    <p key={row.row} className="text-destructive">
                      Row {row.row}: {row.error}
                    </p>
                  ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
      </PageTabs>
    </div>
  );
}
