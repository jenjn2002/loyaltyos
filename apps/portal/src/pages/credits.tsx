import { ui } from "@/lib/ui-text";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle,
  History,
  Loader2,
  Plus,
  RefreshCw,
  Send,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { ApiError, fetchApi } from "../lib/api-client";
import { createUuid } from "../lib/random-uuid";
import { getSession } from "../lib/auth";
import { PointTypeIcon } from "../components/point-type-icon";
import { RecognitionTransactionDetails, recognitionAmount, recognitionCounterpartyLabel, recognitionDirection } from "../components/recognition-transaction-details";
import { useCustomerCopy } from "../lib/customer-copy";
import type {
  CreditBalance,
  CreditCategory,
  RecognitionFeedItem,
} from "../types";

interface DirectoryMember {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  department: string | null;
  photoUrl: string | null;
}

interface RecipientRow {
  memberId: string;
  amount: string;
  message: string;
}

const controlClass =
  "block w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm";

function requestKey(): string {
  return `${createUuid()}-${Date.now().toString(36)}`;
}

interface GivePayload {
  sourceBatchId?: string;
  sourcePointTypeId: string;
  destinationPointTypeId: string;
  recipients: { memberId: string; amount: number; message?: string }[];
  message?: string;
  categoryId?: string;
}

interface PendingGive {
  version: 1;
  memberId: string;
  programId: string;
  idempotencyKey: string;
  payload: GivePayload;
  createdAt: string;
}

type PendingGiveState =
  | { kind: "none" }
  | { kind: "ready"; operation: PendingGive }
  | { kind: "invalid" };

const PENDING_GIVE_STORAGE_PREFIX = "loyaltyos:pending-give:v1";
const SAFE_GIVE_REJECTION_CODES = new Set([
  "POINT_BATCH_INSUFFICIENT",
  "POINT_BATCH_NOT_AVAILABLE",
  "POINT_BATCH_SELECTION_NOT_ALLOWED",
  "POINT_YEARLY_GIVE_LIMIT_EXCEEDED",
  "POINT_PAIR_LIMIT_EXCEEDED",
  "POINT_ALLOWANCE_INSUFFICIENT",
  "POINT_INSUFFICIENT_BALANCE",
  "POINT_GIVE_MESSAGE_REQUIRED",
  "POINT_CATEGORY_NOT_FOUND",
  "POINT_TYPE_NOT_FOUND",
  "POINT_DUPLICATE_RECIPIENT",
  "POINT_SELF_GIVE_FORBIDDEN",
  "POINT_RECIPIENT_NOT_FOUND",
  "POINT_RECIPIENT_LIMIT",
  "POINT_MULTI_RECIPIENT_DISABLED",
  "POINT_GIVE_DISABLED",
  "POINT_TRANSFER_NOT_ALLOWED",
  "POINT_TRANSFER_RATIO_INVALID",
]);

function pendingGiveStorageKey(identity: { memberId: string; programId: string }): string {
  return `${PENDING_GIVE_STORAGE_PREFIX}:${encodeURIComponent(identity.programId)}:${encodeURIComponent(identity.memberId)}`;
}

function isGivePayload(value: unknown): value is GivePayload {
  if (!value || typeof value !== "object") return false;
  const payload = value as Partial<GivePayload>;
  return typeof payload.sourcePointTypeId === "string" && payload.sourcePointTypeId.length > 0 &&
    typeof payload.destinationPointTypeId === "string" && payload.destinationPointTypeId.length > 0 &&
    Array.isArray(payload.recipients) && payload.recipients.length > 0 &&
    payload.recipients.every((recipient) => Boolean(recipient) && typeof recipient.memberId === "string" &&
      recipient.memberId.length > 0 && Number.isInteger(recipient.amount) && recipient.amount > 0 &&
      (recipient.message === undefined || typeof recipient.message === "string")) &&
    (payload.sourceBatchId === undefined || (typeof payload.sourceBatchId === "string" && payload.sourceBatchId.length > 0)) &&
    (payload.message === undefined || typeof payload.message === "string") &&
    (payload.categoryId === undefined || typeof payload.categoryId === "string");
}

function readPendingGive(identity: { memberId: string; programId: string } | null): PendingGiveState {
  if (!identity) return { kind: "none" };
  try {
    const raw = sessionStorage.getItem(pendingGiveStorageKey(identity));
    if (!raw) return { kind: "none" };
    const value = JSON.parse(raw) as Partial<PendingGive>;
    if (
      value.version !== 1 ||
      value.memberId !== identity.memberId ||
      value.programId !== identity.programId ||
      typeof value.idempotencyKey !== "string" || value.idempotencyKey.length < 8 ||
      typeof value.createdAt !== "string" || !Number.isFinite(Date.parse(value.createdAt)) ||
      !isGivePayload(value.payload)
    ) return { kind: "invalid" };
    return { kind: "ready", operation: value as PendingGive };
  } catch {
    return { kind: "invalid" };
  }
}

function sameGiveOwner(
  operation: Pick<PendingGive, "memberId" | "programId">,
  identity: { memberId: string; programId: string } | null,
): boolean {
  return Boolean(identity && operation.memberId === identity.memberId && operation.programId === identity.programId);
}

function savePendingGive(operation: PendingGive): void {
  sessionStorage.setItem(pendingGiveStorageKey(operation), JSON.stringify(operation));
}

function clearPendingGive(operation: PendingGive): boolean {
  const key = pendingGiveStorageKey(operation);
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return true;
    const saved = JSON.parse(raw) as Partial<PendingGive>;
    if (saved.idempotencyKey !== operation.idempotencyKey) return false;
    sessionStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

function safelyRejectedGive(error: Error): boolean {
  return error instanceof ApiError && SAFE_GIVE_REJECTION_CODES.has(error.code ?? "");
}

function containsDecimalSeparator(value: string): boolean {
  return /[.,]/.test(value);
}

function memberName(member: DirectoryMember): string {
  return [member.firstName, member.lastName].filter(Boolean).join(" ") || member.id;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function remainingExpiryDays(expiryAt: string | null): number | null {
  if (!expiryAt) return null;
  const expiryDate = new Date(expiryAt);
  if (!Number.isFinite(expiryDate.getTime())) return null;
  const today = new Date();
  const expiryDay = Date.UTC(expiryDate.getFullYear(), expiryDate.getMonth(), expiryDate.getDate());
  const currentDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.max(0, Math.ceil((expiryDay - currentDay) / DAY_MS));
}

function useExpiryRefresh(): void {
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => {
      setTick((value) => value + 1);
    }, 60_000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);
}

function expiryLabel(wallet: CreditBalance): string {
  const expiredLabel = wallet.expiredPoints > 0
    ? `${ui("Expired points (total)")}: ${wallet.expiredPoints.toLocaleString()}`
    : "";
  if (wallet.balance <= 0) {
    return expiredLabel
      ? `${ui("No points remaining")} · ${expiredLabel}`
      : ui("No points remaining");
  }
  let label: string;
  if (wallet.expiryMode === "NEVER") label = ui("Does not expire");
  else if (wallet.expiryMode === "AFTER_DAYS" || wallet.expiryMode === "FIXED_DATE") {
    const expiryAt = wallet.expiryAt ?? wallet.fixedExpiryAt;
    const days = remainingExpiryDays(expiryAt);
    if (days === 0) label = ui("Expires today");
    else if (days !== null) label = `${ui("Expires in")} ${String(days)} ${ui("days")}`;
    else label = wallet.expiryMode === "AFTER_DAYS"
      ? `${ui("Expires")} ${String(wallet.expiryDays)} ${ui("days from point creation")}`
      : ui("Fixed expiry date");
  } else label = ui("Expiry is set for each grant");
  return expiredLabel ? `${label} · ${expiredLabel}` : label;
}

export function formatExchangeValue(amount: number, currency: string): string {
  const configuredCurrency = currency.trim();
  const currencyAliases: Record<string, string> = {
    "VNĐ": "VND",
    VND: "VND",
  };
  const isoCurrency = currencyAliases[configuredCurrency.toUpperCase()] ?? configuredCurrency;

  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: isoCurrency,
    }).format(amount);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return `${new Intl.NumberFormat().format(amount)} ${configuredCurrency}`.trim();
  }
}

export default function Credits(): JSX.Element {
  const copy = useCustomerCopy();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedSection = searchParams.get("section");
  const activeSection = requestedSection === "recognition" || requestedSection === "activity"
    ? requestedSection
    : "balances";
  useExpiryRefresh();
  const currentIdentity = getSession();
  const currentIdentityKey = currentIdentity ? pendingGiveStorageKey(currentIdentity) : "";
  const [pendingGiveIdentityKey, setPendingGiveIdentityKey] = useState(currentIdentityKey);
  const [pendingGive, setPendingGive] = useState<PendingGiveState>(() => readPendingGive(currentIdentity));
  const [sourcePointTypeId, setSourcePointTypeId] = useState("");
  const [destinationPointTypeId, setDestinationPointTypeId] = useState("");
  const [sourceBatchId,setSourceBatchId] = useState("");
  const [recipients, setRecipients] = useState<RecipientRow[]>([
    { memberId: "", amount: "", message: "" },
  ]);
  const [selectedMemberOptions, setSelectedMemberOptions] = useState<Record<string, DirectoryMember>>({});
  const [message, setMessage] = useState("");
  const [messageMode, setMessageMode] = useState<"shared" | "individual">("shared");
  const [categoryId, setCategoryId] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeType, setNoticeType] = useState<"success" | "error" | null>(null);
  const [feedPage, setFeedPage] = useState(1);
  const [memberPage, setMemberPage] = useState(1);
  const [memberSearch, setMemberSearch] = useState("");
  const [feedKind, setFeedKind] = useState<"all" | "received" | "given">("all");

  useEffect(() => {
    const syncPendingGiveForAccount = () => {
      const identity = getSession();
      setPendingGiveIdentityKey(identity ? pendingGiveStorageKey(identity) : "");
      setPendingGive(readPendingGive(identity));
      setSourcePointTypeId("");
      setDestinationPointTypeId("");
      setSourceBatchId("");
      setRecipients([{ memberId: "", amount: "", message: "" }]);
      setSelectedMemberOptions({});
      setMessage("");
      setMessageMode("shared");
      setCategoryId("");
      setNotice(null);
      setNoticeType(null);
    };
    window.addEventListener("loyaltyos:auth-changed", syncPendingGiveForAccount);
    return () => window.removeEventListener("loyaltyos:auth-changed", syncPendingGiveForAccount);
  }, []);

  const wallets = useQuery({
    queryKey: ["credits", "balances"],
    queryFn: () => fetchApi<CreditBalance[]>("/members/me/credits"),
    staleTime: 0,
    refetchOnMount: "always",
  });
  const members = useQuery({
    queryKey: ["members", "directory", memberSearch, memberPage],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(memberPage), pageSize: "50" });
      if (memberSearch.trim()) params.set("search", memberSearch.trim());
      return fetchApi<{ items: DirectoryMember[]; totalPages: number }>(`/members/directory?${params.toString()}`);
    },
  });
  const categories = useQuery({
    queryKey: ["credits", "categories"],
    queryFn: () => fetchApi<CreditCategory[]>("/credits/categories"),
  });
  const recognitionFeed = useQuery({
    queryKey: ["credits", "recognition-feed", feedPage, feedKind],
    queryFn: () =>
      fetchApi<{ items: RecognitionFeedItem[]; page: number; totalPages: number }>(
        `/members/me/recognition-feed?page=${String(feedPage)}&pageSize=10&kind=${feedKind}`,
      ),
  });
  const giveWallets = useMemo(
    () =>
      (wallets.data ?? []).filter((wallet) => wallet.giveEnabled && wallet.transferTargets.length),
    [wallets.data],
  );
  const sourceWallet = giveWallets.find((wallet) => wallet.pointTypeId === sourcePointTypeId);
  const destination = sourceWallet?.transferTargets.find(
    (target) => target.id === destinationPointTypeId,
  );
  const pendingGiveMatchesCurrentAccount = Boolean(
    currentIdentity && pendingGiveIdentityKey === currentIdentityKey &&
      pendingGive.kind === "ready" && sameGiveOwner(pendingGive.operation, currentIdentity),
  );
  const pendingGiveIsInvalidForCurrentAccount = Boolean(
    currentIdentity && pendingGiveIdentityKey === currentIdentityKey && pendingGive.kind === "invalid",
  );
  const hasPendingGiveForCurrentAccount = pendingGiveMatchesCurrentAccount || pendingGiveIsInvalidForCurrentAccount;
  useEffect(()=>{
    if(!pendingGiveMatchesCurrentAccount || pendingGive.kind!=="ready")return;
    const payload=pendingGive.operation.payload;
    setSourcePointTypeId(payload.sourcePointTypeId);setDestinationPointTypeId(payload.destinationPointTypeId);setSourceBatchId(payload.sourceBatchId??"");
    setRecipients(payload.recipients.map(recipient=>({memberId:recipient.memberId,amount:String(recipient.amount),message:recipient.message??""})));
    setMessage(payload.message??"");setMessageMode(payload.recipients.some(recipient=>recipient.message)?"individual":"shared");setCategoryId(payload.categoryId??"");
  },[pendingGiveMatchesCurrentAccount,pendingGive]);
  useEffect(() => {
    if (!sourcePointTypeId && giveWallets[0]) {
      setSourcePointTypeId(giveWallets[0].pointTypeId);
      setDestinationPointTypeId(giveWallets[0].transferTargets[0]?.id ?? "");
    }
  }, [giveWallets, sourcePointTypeId]);

  useEffect(() => {
    if (noticeType !== "success") return;
    const timer = window.setTimeout(() => {
      setNotice(null);
      setNoticeType(null);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [notice, noticeType]);

  const give = useMutation({
    onMutate: () => {
      setNotice(null);
      setNoticeType(null);
    },
    mutationFn: (operation: PendingGive) => {
      if (!sameGiveOwner(operation, getSession())) {
        throw new Error(copy("Your account changed. Sign back in to resume this Give request.", "Tài khoản đã thay đổi. Hãy đăng nhập lại để tiếp tục yêu cầu Give này."));
      }
      return fetchApi("/credits/give", {
        method: "POST",
        headers: { "Idempotency-Key": operation.idempotencyKey },
        body: JSON.stringify(operation.payload),
      });
    },
    onSuccess: async (_result, operation) => {
      const isCurrentAccount = sameGiveOwner(operation, getSession());
      const recoveryRecordCleared = clearPendingGive(operation);
      if (isCurrentAccount && recoveryRecordCleared) {
        setPendingGive({ kind: "none" });
        setPendingGiveIdentityKey(pendingGiveStorageKey(operation));
      }
      if (isCurrentAccount && !recoveryRecordCleared) {
        setNotice(copy("Give succeeded, but its saved recovery record could not be cleared. Resume it again to safely confirm completion.", "Đã gửi Give, nhưng không thể xóa bản lưu khôi phục. Hãy tiếp tục yêu cầu một lần nữa để xác nhận hoàn tất an toàn."));
        setNoticeType("error");
        setPendingGive(readPendingGive(operation));
        return;
      }
      if (!isCurrentAccount) return;
      setNotice(ui("Recognition sent successfully."));
      setNoticeType("success");
      setMessage("");
      setMessageMode("shared");
      setRecipients([{ memberId: "", amount: "", message: "" }]);
      setSourceBatchId("");
      setSelectedMemberOptions({});
      setCategoryId("");
      await queryClient.invalidateQueries({ queryKey: ["credits"] });
    },
    onError: (error: Error, operation) => {
      if (!sameGiveOwner(operation, getSession())) return;
      if (safelyRejectedGive(error) && clearPendingGive(operation)) {
        setPendingGive({ kind: "none" });
        setPendingGiveIdentityKey(pendingGiveStorageKey(operation));
      }
      setNoticeType("error");
      if(error instanceof ApiError && error.code?.startsWith("POINT_BATCH"))void queryClient.invalidateQueries({queryKey:["credits","balances"]});
      setNotice(
        error instanceof ApiError && error.code === "POINT_BATCH_INSUFFICIENT"
          ? copy("The selected batch has insufficient available points. Choose another batch or reduce the amount.", "Lô đã chọn không đủ điểm khả dụng. Hãy chọn lô khác hoặc giảm số điểm.")
          : error instanceof ApiError && error.code === "POINT_BATCH_NOT_AVAILABLE"
          ? copy("This batch is no longer available. Choose another batch.", "Lô điểm này không còn khả dụng. Hãy chọn lô khác.")
          : error instanceof ApiError && error.code === "POINT_BATCH_SELECTION_NOT_ALLOWED"
          ? copy("Batch selection is available for P-credit only.", "Chỉ P-credit mới có thể chọn lô.")
          : error instanceof ApiError && error.code === "POINT_YEARLY_GIVE_LIMIT_EXCEEDED"
          ? copy("This Give would exceed the yearly limit for the selected wallet.", "Lần Give này sẽ vượt giới hạn hằng năm của ví đang chọn.")
          : error instanceof ApiError && error.code === "POINT_PAIR_LIMIT_EXCEEDED"
          ? ui("You have exceeded the Give limit for this recipient. Reduce the amount or choose another recipient.")
          : error instanceof ApiError && error.code === "POINT_ALLOWANCE_INSUFFICIENT"
            ? ui("You have exceeded your Give limit for this period.")
            : error instanceof ApiError && error.code === "POINT_INSUFFICIENT_BALANCE"
              ? ui("Your wallet does not have enough points to Give this amount.")
              : error.message,
      );
    },
  });

  const beginGive = () => {
    if (give.isPending || hasPendingGiveForCurrentAccount) return;
    const identity = getSession();
    if (!identity) {
      setNotice(copy("Sign in again before sending recognition.", "Hãy đăng nhập lại trước khi gửi lời ghi nhận."));
      setNoticeType("error");
      return;
    }
    const stored = readPendingGive(identity);
    if (stored.kind !== "none") {
      setPendingGiveIdentityKey(pendingGiveStorageKey(identity));
      setPendingGive(stored);
      setNotice(null);
      setNoticeType(null);
      return;
    }
    if (!window.confirm(ui("Send the recognition above to the selected colleague(s)?"))) return;
    const operation: PendingGive = {
      version: 1,
      memberId: identity.memberId,
      programId: identity.programId,
      idempotencyKey: requestKey(),
      createdAt: new Date().toISOString(),
      payload: {
        sourcePointTypeId,
        destinationPointTypeId,
        ...(sourceWallet?.code === "P" && sourceBatchId ? {sourceBatchId} : {}),
        recipients: recipients.map((row) => ({
          memberId: row.memberId,
          amount: Number(row.amount),
          ...(messageMode === "individual" && row.message.trim() ? { message: row.message.trim() } : {}),
        })),
        ...(messageMode === "shared" && message.trim() ? { message: message.trim() } : {}),
        ...(categoryId ? { categoryId } : {}),
      },
    };
    try {
      savePendingGive(operation);
    } catch {
      setNotice(copy("This request could not be saved for safe retry, so it was not sent. Check your browser storage and try again.", "Không thể lưu yêu cầu để thử lại an toàn nên yêu cầu chưa được gửi. Hãy kiểm tra bộ nhớ trình duyệt rồi thử lại."));
      setNoticeType("error");
      return;
    }
    setPendingGiveIdentityKey(pendingGiveStorageKey(identity));
    setPendingGive({ kind: "ready", operation });
    give.mutate(operation);
  };

  const resumePendingGive = () => {
    if (!pendingGiveMatchesCurrentAccount || pendingGive.kind !== "ready" || give.isPending) return;
    if (!sameGiveOwner(pendingGive.operation, getSession())) {
      setNotice(copy("Your account changed. Sign back in to resume this Give request.", "Tài khoản đã thay đổi. Hãy đăng nhập lại để tiếp tục yêu cầu Give này."));
      setNoticeType("error");
      return;
    }
    if (!window.confirm(copy("The earlier attempt may already have reached the server. Resume with the same saved recipient, amount and message?", "Yêu cầu trước có thể đã đến máy chủ. Tiếp tục với đúng người nhận, số điểm và lời nhắn đã lưu?"))) return;
    give.mutate(pendingGive.operation);
  };

  const sourceBatches = sourceWallet?.code === "P" ? sourceWallet.creditBatches ?? [] : [];
  const chosenBatch = sourceBatches.find(batch=>batch.id===sourceBatchId);
  const sourceAvailable = Math.min(sourceWallet?.balance ?? 0, sourceWallet?.allowance?.remaining ?? Number.POSITIVE_INFINITY, sourceWallet?.code === "P" && sourceBatchId ? chosenBatch?.remainingAmount ?? 0 : Number.POSITIVE_INFINITY);
  const sourceTotal = recipients.reduce((sum, row) => {
    const amount = Number(row.amount);
    return sum + (Number.isFinite(amount) ? amount : 0);
  }, 0);
  let previewRemaining = sourceTotal;
  const batchPreview = (sourceBatchId ? sourceBatches.filter(batch=>batch.id===sourceBatchId) : sourceBatches).flatMap((batch,index)=>{
    if(previewRemaining<=0 && !(sourceTotal<=0 && index===0))return [];
    const amount=Math.min(Math.max(0,previewRemaining),batch.remainingAmount);previewRemaining-=amount;
    return [{batch,amount,index:sourceBatches.findIndex(item=>item.id===batch.id)+1}];
  });
  const destinationTotal = destination
    ? (sourceTotal / destination.sourceAmount) * destination.destinationAmount
    : 0;
  const messageMissing = Boolean(
    sourceWallet?.requireGiveMessage &&
    (messageMode === "shared"
      ? !message.trim()
      : recipients.some((row) => !row.message.trim())),
  );
  const giveDisabledReasons: string[] = [];
  if (!sourcePointTypeId || !destinationPointTypeId) giveDisabledReasons.push(ui("No transfer destination is available."));
  if (recipients.some((row) => !row.memberId)) giveDisabledReasons.push(ui("Select a colleague for each recipient."));
  if (recipients.some((row) => containsDecimalSeparator(row.amount))) {
    giveDisabledReasons.push(ui("Decimals and commas are not allowed. Enter a whole number."));
  }
  if (recipients.some((row) => !Number.isFinite(Number(row.amount)) || Number(row.amount) <= 0)) {
    giveDisabledReasons.push(ui("Enter a positive amount for each recipient."));
  }
  if (sourceTotal > (sourceWallet?.balance ?? 0)) giveDisabledReasons.push(ui("Your wallet does not have enough points to Give this amount."));
  if (sourceWallet?.code === "P" && sourceBatchId && (!chosenBatch || sourceTotal > chosenBatch.remainingAmount)) giveDisabledReasons.push(copy("The selected batch has insufficient available points. Choose another batch or reduce the amount.", "Lô đã chọn không đủ điểm khả dụng. Hãy chọn lô khác hoặc giảm số điểm."));
  if (sourceWallet?.allowance && sourceTotal > sourceWallet.allowance.remaining) giveDisabledReasons.push(ui("You have exceeded your Give limit for this period."));
  if (destination && recipients.some((row) => Number(row.amount) > 0 && Number(row.amount) % destination.sourceAmount !== 0)) {
    giveDisabledReasons.push(ui("Amounts must follow the configured transfer increment."));
  }
  if (messageMissing) giveDisabledReasons.push(ui("A recognition message is required for this point type."));

  const secondaryQueries = [
    members,
    categories,
    recognitionFeed,
  ];
  const unavailableSections = secondaryQueries.filter((query) => query.isError).length;

  if (wallets.isLoading) {
    return (
      <div className="mx-auto flex min-h-[60vh] w-full max-w-2xl flex-col items-center justify-center gap-3 px-4 py-10 pb-20">
        <Loader2 className="h-8 w-8 animate-spin text-[var(--color-primary)]" />
        <p className="text-sm text-[var(--color-text-secondary)]">{ui("Loading credit wallets…")}</p>
      </div>
    );
  }

  if (wallets.isError) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-10 pb-20">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-5 w-5" />{ui("Credits could not be loaded")}</div>
          <p className="mt-2 text-sm">
            {wallets.error instanceof Error ? wallets.error.message : ui("Please try again.")}
          </p>
          <button
            type="button"
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold"
            onClick={() => void wallets.refetch()}
          >
            <RefreshCw className="h-4 w-4" />{ui("Retry")}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 px-4 py-6 pb-20">
      <header>
        <p className="text-sm font-medium text-[var(--color-text-secondary)]">{ui("Wallets")}</p>
        <h1 className="mt-1 text-2xl font-bold">{ui("Points & recognition")}</h1>
      </header>

      {unavailableSections > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p>{unavailableSections} {ui("supporting section(s) could not be loaded.")}</p>
          <button
            type="button"
            className="mt-2 inline-flex items-center gap-1 font-semibold"
            onClick={() => {
              secondaryQueries
                .filter((query) => query.isError)
                .forEach((query) => {
                  void query.refetch();
                });
            }}
          >
            <RefreshCw className="h-4 w-4" />{ui("Retry unavailable sections")}</button>
        </div>
      )}

      <nav className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label={ui("Points page sections")}>
        {([
          ["balances", "Balances", wallets.data?.length],
          ["recognition", "Give recognition", undefined],
          ["activity", "Activity", undefined],
        ] as const).map(([key, label, count]) => (
          <button key={key} type="button" aria-pressed={activeSection === key} onClick={() => { const next = new URLSearchParams(searchParams); next.set("section", key); setSearchParams(next); }} className={`flex min-h-11 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${activeSection === key ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white" : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)]"}`}>
            {ui(label)}{count != null && count > 0 && <span className={`rounded-full px-1.5 py-0.5 text-xs ${activeSection === key ? "bg-white/20" : "bg-[var(--color-surface-secondary)]"}`}>{count}</span>}
          </button>
        ))}
      </nav>
      {hasPendingGiveForCurrentAccount && activeSection !== "recognition" && (
        <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p>{copy("A Give request is waiting for you to resume it with the same saved details.", "Có một yêu cầu Give đang chờ bạn tiếp tục với đúng thông tin đã lưu.")}</p>
          <button type="button" onClick={() => { const next = new URLSearchParams(searchParams); next.set("section", "recognition"); setSearchParams(next); }} className="mt-2 min-h-10 font-semibold underline">{copy("Open pending Give", "Mở yêu cầu Give đang chờ")}</button>
        </div>
      )}
      {activeSection === "balances" && (
      <details open className="rounded-2xl border border-[var(--color-border)] p-4">
        <summary className="cursor-pointer list-none text-lg font-semibold">{ui("Point balances")}</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2" aria-label={ui("Point balances")}>
          {(wallets.data ?? []).map((wallet) => (
            <div
              key={wallet.pointTypeId}
              className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)] p-4"
              style={{ borderTopColor: wallet.color ?? undefined, borderTopWidth: 3 }}
            >
              <div className="flex items-center justify-between gap-2 text-sm font-semibold">
                <span className="flex items-center gap-2">
                  <PointTypeIcon icon={wallet.icon} className="h-4 w-4" /> {wallet.name}
                </span>
                <span className="text-xs text-[var(--color-text-secondary)]">{wallet.code}</span>
              </div>
              <p className="mt-2 text-3xl font-bold">{wallet.balance.toLocaleString()}</p>
              <p className="text-xs text-[var(--color-text-secondary)]">{wallet.unitLabel}</p>
              <p className="mt-2 text-xs text-[var(--color-text-secondary)]">{expiryLabel(wallet)}</p>
              {!(wallet.creditBatches?.length) && (wallet.expiryLots?.length ?? 0) > 0 && <div className="mt-3 border-t border-[var(--color-border)] pt-2">
                <p className="text-xs font-semibold">{ui("Points by expiry")}</p>
                <ul className="mt-1 space-y-1 text-xs text-[var(--color-text-secondary)]">
                  {wallet.expiryLots?.map((lot) => <li key={`${lot.expiresAt}-${lot.amount}`} className="flex justify-between gap-2"><span>{lot.amount.toLocaleString()} {wallet.unitLabel}</span><span>{ui("Expires")}: {new Date(lot.expiresAt).toLocaleDateString()}</span></li>)}
                </ul>
              </div>}
              {wallet.allowance && (
                <p className="mt-1 text-xs font-medium text-[var(--color-primary)]">
                  {ui("Give limit remaining:")} {wallet.allowance.remaining.toLocaleString()} /{" "}
                  {wallet.allowance.allocated.toLocaleString()}
                </p>
              )}
            </div>
          ))}
          {(wallets.data ?? []).length === 0 && (
            <p className="sm:col-span-2 rounded-xl border border-dashed p-5 text-sm text-[var(--color-text-secondary)]">{ui("No member-visible point types are currently configured.")}</p>
          )}
        </div>
        {(wallets.data ?? []).filter(wallet => (wallet.creditBatches?.length ?? 0) > 0).map(wallet => (
          <details key={wallet.pointTypeId} open className="mt-3 border-t border-[var(--color-border)] pt-3">
                <summary className="cursor-pointer text-sm font-semibold">{copy("P-credit batches and expiry dates", "Các lô P-credit và ngày hết hạn")} ({wallet.creditBatches!.length})</summary>
                <p className="mt-2 text-xs text-[var(--color-text-secondary)]">{copy("Each Seed keeps its own expiry. Give and Redeem use the earliest-expiring credits first. Dates use Vietnam time (UTC+7).", "Mỗi lần Seed giữ hạn sử dụng riêng. Give và Redeem trừ lô hết hạn sớm nhất trước. Thời gian hiển thị theo giờ Việt Nam (UTC+7).")}</p>
                <ul className="mt-3 max-h-[36rem] divide-y divide-[var(--color-border)] overflow-auto">
                  {wallet.creditBatches?.map((batch,index)=><li key={batch.id} className="grid grid-cols-[auto_1fr] items-start gap-x-4 gap-y-2 py-4 sm:grid-cols-[4rem_1fr_1.4fr]">
                    <p className="text-sm font-medium">{copy("Batch", "Lô")} {index+1}</p>
                    <div><p className="text-lg font-semibold tabular-nums">{batch.remainingAmount.toLocaleString()} <span className="text-xs font-normal text-[var(--color-text-secondary)]">{wallet.unitLabel} {copy("remaining", "còn lại")}</span></p><div aria-hidden="true" className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-amber-100"><div className="h-full rounded-full bg-amber-400" style={{width:`${Math.max(0,Math.min(100,batch.remainingAmount/Math.max(1,batch.originalAmount)*100))}%`}} /></div><p className="mt-1 text-xs text-[var(--color-text-secondary)]">{copy("Initially granted", "Điểm được cấp ban đầu")}: {batch.originalAmount.toLocaleString()} {wallet.unitLabel}</p></div>
                    <dl className="col-span-2 space-y-1 text-xs text-[var(--color-text-secondary)] sm:col-span-1">
                      <div className="flex flex-wrap gap-x-2"><dt>{ui("Expires")}:</dt><dd><time dateTime={batch.expiresAt}>{new Date(batch.expiresAt).toLocaleString(undefined,{timeZone:"Asia/Ho_Chi_Minh"})} · UTC+7</time></dd></div>
                      {batch.grantedAt && <div className="flex flex-wrap gap-x-2"><dt>{copy("Granted at", "Thời điểm cấp")}:</dt><dd><time dateTime={batch.grantedAt}>{new Date(batch.grantedAt).toLocaleString(undefined,{timeZone:"Asia/Ho_Chi_Minh"})}</time></dd></div>}
                    </dl>
                  </li>)}
                </ul>
              </details>
        ))}
      </details>
      )}

      {activeSection === "recognition" && (giveWallets.length > 0 || hasPendingGiveForCurrentAccount) && (
        <details open className="rounded-2xl border border-[var(--color-border)] p-4">
          <summary className="flex cursor-pointer list-none items-center gap-2">
            <Send className="h-5 w-5 text-[var(--color-primary)]" />
            <h2 className="text-lg font-semibold">{ui("Give recognition")}</h2>
          </summary>
          <div className="mt-4 space-y-3">
            {pendingGiveMatchesCurrentAccount && pendingGive.kind === "ready" && (
              <div role="status" className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
                <p>{copy("This Give request may already have reached the server. Its recipient, amount and message are locked until you resume it with the same request key.", "Yêu cầu Give này có thể đã đến máy chủ. Người nhận, số điểm và lời nhắn đã khóa cho đến khi bạn tiếp tục bằng cùng mã yêu cầu.")}</p>
                <ul className="list-inside list-disc">
                  {pendingGive.operation.payload.recipients.map((recipient, index) => (
                    <li key={`${recipient.memberId}-${index}`}>{recipient.memberId} · {recipient.amount.toLocaleString()} {copy("points", "điểm")}</li>
                  ))}
                </ul>
                <button type="button" disabled={give.isPending} onClick={resumePendingGive} className="min-h-11 rounded-lg border border-amber-700 px-3 py-2 font-semibold underline disabled:opacity-50">
                  {give.isPending ? ui("Sending…") : copy("Resume pending Give", "Tiếp tục yêu cầu Give")}
                </button>
              </div>
            )}
            {pendingGiveIsInvalidForCurrentAccount && (
              <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">
                {copy("A saved Give request could not be read. For safety, no new Give can be sent from this account in this tab. Reload or contact support.", "Không thể đọc yêu cầu Give đã lưu. Để an toàn, không thể gửi Give mới từ tài khoản này trong tab hiện tại. Hãy tải lại trang hoặc liên hệ bộ phận hỗ trợ.")}
              </p>
            )}
            <p className="text-sm font-semibold">{copy("1. Choose point types", "1. Chọn loại điểm")}</p>
            <label
              className="block text-sm font-medium"
              data-help={copy("Points are taken from this wallet you own. Any Give allowance can further limit the amount.", "Điểm sẽ được trừ từ ví của bạn. Hạn mức Give (nếu có) có thể giới hạn số điểm được gửi.")}
            >{copy("Your wallet", "Ví của bạn")}<select
                disabled={hasPendingGiveForCurrentAccount}
                className={`mt-1 ${controlClass}`}
                value={sourcePointTypeId}
                onChange={(event) => {
                  const sourceId = event.target.value;
                  const source = giveWallets.find((wallet) => wallet.pointTypeId === sourceId);
                  setSourcePointTypeId(sourceId);
                      setSourceBatchId("");
                  setDestinationPointTypeId(source?.transferTargets[0]?.id ?? "");
                }}
              >
                {giveWallets.map((wallet) => (
                  <option key={wallet.pointTypeId} value={wallet.pointTypeId}>
                    {wallet.name}
                  </option>
                ))}
              </select>
            </label>
            <label
              className="block text-sm font-medium"
              data-help={copy("Only point types allowed by your program appear here. The amount the recipient gets follows the shown ratio.", "Chỉ các loại điểm được chương trình cho phép mới xuất hiện. Số điểm người nhận nhận được tính theo tỷ lệ hiển thị.")}
            >{copy("Recipient's wallet", "Ví người nhận")}<select
                disabled={hasPendingGiveForCurrentAccount}
                className={`mt-1 ${controlClass}`}
                value={destinationPointTypeId}
                onChange={(event) => {
                  setDestinationPointTypeId(event.target.value);
                }}
              >
                {(sourceWallet?.transferTargets ?? []).map((target) => (
                  <option key={target.id} value={target.id}>
                    {target.name} ({target.sourceAmount}:{target.destinationAmount})
                  </option>
                ))}
              </select>
            </label>

            {sourceWallet?.code === "P" && <div className="space-y-2 rounded-lg border border-[var(--color-border)] p-3">
              <label htmlFor="give-source-batch" className="block text-sm font-medium">{copy("P-credit batch to use", "Lô P-credit dùng để Give")}</label>
              <select id="give-source-batch" className={controlClass} disabled={hasPendingGiveForCurrentAccount} value={sourceBatchId} onChange={event=>setSourceBatchId(event.target.value)}>
                <option value="">{copy("Automatic · earliest expiry first", "Tự động · lô hết hạn sớm nhất trước")}</option>
                {sourceBatchId && !sourceBatches.some(batch=>batch.id===sourceBatchId) && <option value={sourceBatchId}>{copy("Saved batch · resume the pending request", "Lô đã lưu · tiếp tục yêu cầu đang chờ")}</option>}
                {sourceBatches.map((batch,index)=><option key={batch.id} value={batch.id}>{copy("Batch", "Lô")} {index+1} · {batch.remainingAmount.toLocaleString()} {sourceWallet.unitLabel} · {copy("Expires", "Hết hạn")}: {new Date(batch.expiresAt).toLocaleString(undefined,{timeZone:"Asia/Ho_Chi_Minh"})}</option>)}
              </select>
              <p className="text-xs text-[var(--color-text-secondary)]">{copy("Choose a specific batch to spend only from that batch. Automatic can use multiple batches, starting with the earliest expiry.", "Chọn lô cụ thể để chỉ trừ điểm trong lô đó. Chế độ tự động có thể dùng nhiều lô, bắt đầu từ lô hết hạn sớm nhất.")}</p>
              <ul className="space-y-1 text-xs" aria-label={copy("Batches selected for this Give", "Các lô dự kiến dùng cho lần Give này")}>{batchPreview.map(({batch,amount,index})=><li key={batch.id}>{copy("Batch", "Lô")} {index} · {amount>0 ? `${amount.toLocaleString()} / ` : ""}{batch.remainingAmount.toLocaleString()} {sourceWallet.unitLabel} · {copy("Expires", "Hết hạn")}: {new Date(batch.expiresAt).toLocaleString(undefined,{timeZone:"Asia/Ho_Chi_Minh"})}</li>)}</ul>
            </div>}
            <label className="block text-xs font-medium">
              {copy("2. Choose colleague(s)", "2. Chọn đồng nghiệp")}
              <input
                disabled={hasPendingGiveForCurrentAccount}
                value={memberSearch}
                onChange={(event) => {
                  setMemberSearch(event.target.value);
                  setMemberPage(1);
                }}
                placeholder={ui("Name, email or department")}
                className={`mt-1 ${controlClass}`}
              />
            </label>
            {members.isLoading && <p role="status" className="text-sm text-[var(--color-text-secondary)]">{copy("Loading colleagues…", "Đang tải danh sách đồng nghiệp…")}</p>}
            {members.isError && <p role="alert" className="text-sm text-red-700">
              {copy("Could not load colleagues.", "Chưa tải được danh sách đồng nghiệp.")} {" "}
              <button type="button" disabled={members.isFetching} onClick={() => void members.refetch()} className="underline">{copy("Try again", "Thử lại")}</button>
            </p>}
            {members.data && members.data.items.length === 0 && <p role="status" className="text-sm text-[var(--color-text-secondary)]">
              {memberSearch.trim() ? copy("No colleagues found. Try another name, email, or department.", "Không tìm thấy đồng nghiệp. Hãy thử tên, email hoặc phòng ban khác.") : copy("No colleagues are available to receive recognition.", "Hiện không có đồng nghiệp để nhận ghi nhận.")}
            </p>}
            {recipients.map((recipient, index) => {
              const pageMembers = members.data?.items ?? [];
              const selectedMember = selectedMemberOptions[recipient.memberId];
              const selectedByOtherRows = new Set(
                recipients.filter((_, rowIndex) => rowIndex !== index).map((row) => row.memberId),
              );
              const availableMembers = pageMembers.filter((member) => !selectedByOtherRows.has(member.id));
              const recipientOptions = selectedMember && !availableMembers.some((member) => member.id === selectedMember.id)
                ? [selectedMember, ...availableMembers]
                : availableMembers;
              return (
              <div
                key={index}
                className="grid grid-cols-1 gap-2 rounded-xl bg-[var(--color-surface-secondary)] p-3 sm:grid-cols-[minmax(0,1fr)_7rem_auto]"
              >
                <label
                  className="text-xs font-medium"
                  data-help={ui("The active colleague receiving this recognition.")}
                >{copy("Colleague", "Đồng nghiệp")}<select
                    disabled={hasPendingGiveForCurrentAccount || members.isLoading || members.isError}
                    aria-label={`Recipient ${String(index + 1)}`}
                    value={recipient.memberId}
                    onChange={(event) => {
                      if (recipients.some((row, rowIndex) => rowIndex !== index && row.memberId === event.target.value)) return;
                      const selected = pageMembers.find((member) => member.id === event.target.value);
                      if (selected) {
                        setSelectedMemberOptions((current) => ({ ...current, [selected.id]: selected }));
                      }
                      setRecipients((rows) =>
                        rows.map((row, rowIndex) =>
                          rowIndex === index ? { ...row, memberId: event.target.value } : row,
                        ),
                      );
                    }}
                    className={`mt-1 ${controlClass}`}
                  >
                    <option value="">{ui("Select colleague")}</option>
                    {recipientOptions.map((member) => (
                      <option key={member.id} value={member.id}>
                        {memberName(member)}
                        {member.email ? ` · ${member.email}` : ""}
                        {member.department ? ` · ${member.department}` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label
                  className="text-xs font-medium"
                  data-help={copy("Points deducted from your wallet. Your colleague receives the amount shown by the transfer ratio.", "Điểm bị trừ từ ví của bạn. Đồng nghiệp nhận số điểm theo tỷ lệ chuyển đổi.")}
                >{copy("Points to give", "Điểm muốn gửi")}<input
                    aria-label={`Amount for recipient ${String(index + 1)}`}
                    type="text"
                    inputMode="numeric"
                    aria-invalid={containsDecimalSeparator(recipient.amount)}
                    disabled={hasPendingGiveForCurrentAccount}
                    value={recipient.amount}
                    placeholder={String(destination?.sourceAmount ?? 1)}
                    onChange={(event) => {
                      setRecipients((rows) =>
                        rows.map((row, rowIndex) =>
                          rowIndex === index ? { ...row, amount: event.target.value } : row,
                        ),
                      );
                    }}
                    className={`mt-1 ${controlClass}`}
                  />
                  {containsDecimalSeparator(recipient.amount) && <span role="alert" className="mt-1 block text-xs text-red-700">{ui("Decimals and commas are not allowed. Enter a whole number.")}</span>}
                </label>
                <button
                  type="button"
                  aria-label={ui("Remove recipient")}
                  disabled={hasPendingGiveForCurrentAccount || recipients.length === 1}
                  onClick={() => {
                    setRecipients((rows) => rows.filter((_, rowIndex) => rowIndex !== index));
                  }}
                  className="justify-self-start rounded-lg p-2 text-[var(--color-text-secondary)] disabled:opacity-30 sm:mt-5"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                {messageMode === "individual" && <label
                  className="col-span-3 text-xs font-medium"
                  data-help={ui("A separate recognition message for this recipient.")}
                >{ui("Recipient-specific message")}{sourceWallet?.requireGiveMessage ? ui(" (required)") : ui(" (optional)")}<textarea
                    disabled={hasPendingGiveForCurrentAccount}
                    value={recipient.message}
                    onChange={(event) => {
                      setRecipients((rows) =>
                        rows.map((row, rowIndex) =>
                          rowIndex === index ? { ...row, message: event.target.value } : row,
                        ),
                      );
                    }}
                    placeholder={ui("Write a message for this recipient")}
                    className={`mt-1 min-h-20 ${controlClass}`}
                  />
                </label>}
              </div>
              );
            })}
            {(members.data?.totalPages ?? 0) > 1 && (
              <div className="flex items-center justify-between text-sm">
                <button type="button" disabled={hasPendingGiveForCurrentAccount || memberPage <= 1} onClick={() => setMemberPage((value) => value - 1)} className="text-[var(--color-primary)] underline disabled:opacity-40">{ui("Previous")}</button>
                <span>{memberPage} / {members.data?.totalPages}</span>
                <button type="button" disabled={hasPendingGiveForCurrentAccount || memberPage >= (members.data?.totalPages ?? 1)} onClick={() => setMemberPage((value) => value + 1)} className="text-[var(--color-primary)] underline disabled:opacity-40">{ui("Next")}</button>
              </div>
            )}

            {sourceWallet?.allowMultiRecipient &&
              recipients.length < sourceWallet.maxRecipients && (
                <button
                  type="button"
                  disabled={hasPendingGiveForCurrentAccount}
                  onClick={() => {
                    setRecipients((rows) => [
                      ...rows,
                      {
                        memberId: "",
                        amount: destination?.sourceAmount.toString() ?? "1",
                        message: "",
                      },
                    ]);
                  }}
                  className="inline-flex items-center gap-1 text-sm font-medium text-[var(--color-primary)]"
                >
                  <Plus className="h-4 w-4" />{ui("Add recipient")}</button>
              )}

            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">{copy("3. Add a message", "3. Thêm lời nhắn")}</legend>
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" name="give-message-mode" value="shared" disabled={hasPendingGiveForCurrentAccount} checked={messageMode === "shared"} onChange={() => setMessageMode("shared")} />
                {ui("One shared message")}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" name="give-message-mode" value="individual" disabled={hasPendingGiveForCurrentAccount} checked={messageMode === "individual"} onChange={() => setMessageMode("individual")} />
                {ui("A different message for each recipient")}
              </label>
            </fieldset>
            {messageMode === "shared" && <label
              className="block text-sm font-medium"
              data-help={ui("Shared recognition context. It is required when the selected point type requires a message.")}
            >
              {ui("Shared message")}{sourceWallet?.requireGiveMessage ? ui(" (required)") : ui(" (optional)")}
              <textarea
                disabled={hasPendingGiveForCurrentAccount}
                value={message}
                onChange={(event) => {
                  setMessage(event.target.value);
                }}
                className={`mt-1 min-h-20 ${controlClass}`}
              />
            </label>}
            <label
              className="block text-sm font-medium"
              data-help={ui("Optional reporting category selected by your program administrator.")}
            >{ui("Category")}<select
                disabled={hasPendingGiveForCurrentAccount}
                className={`mt-1 ${controlClass}`}
                value={categoryId}
                onChange={(event) => {
                  setCategoryId(event.target.value);
                }}
              >
                <option value="">{ui("No category")}</option>
                {(categories.data ?? []).map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="rounded-lg bg-[var(--color-surface-secondary)] p-3 text-sm">
              <p className="font-semibold">{copy("4. Review", "4. Kiểm tra lại")}</p>
              <p>{ui("Wallet balance:")} <strong>{sourceWallet?.balance.toLocaleString() ?? "0"} {sourceWallet?.unitLabel}</strong></p>
              {sourceWallet?.allowance && <p>{ui("Give limit remaining:")} <strong>{sourceWallet.allowance.remaining.toLocaleString()} / {sourceWallet.allowance.allocated.toLocaleString()}</strong></p>}
              <p>{ui("Maximum you can Give now:")} <strong>{sourceAvailable.toLocaleString()} {sourceWallet?.unitLabel}</strong></p>
              {sourceWallet?.allowance && (
                <p className="mt-1 text-xs text-[var(--color-text-secondary)]">{ui("Your allowance limits how much you can Give in this period.")}</p>
              )}
              <p>{ui("Points to spend:")} <strong>{sourceTotal.toLocaleString()} {sourceWallet?.unitLabel}</strong></p>
              <p>{ui("Recipient total:")} <strong>{destinationTotal.toLocaleString()} {destination?.unitLabel}</strong></p>
            </div>
            {giveDisabledReasons.length > 0 && (
              <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{giveDisabledReasons.join(" ")}</p>
            )}
            <button
              type="button"
              disabled={
                hasPendingGiveForCurrentAccount ||
                give.isPending ||
                !sourcePointTypeId ||
                !destinationPointTypeId ||
                sourceTotal <= 0 ||
                sourceTotal > sourceAvailable ||
                messageMissing ||
                recipients.some((row) => !row.memberId || !Number.isInteger(Number(row.amount)) || Number(row.amount) <= 0 || containsDecimalSeparator(row.amount) || (destination ? Number(row.amount) % destination.sourceAmount !== 0 : false))
              }
              onClick={beginGive}
              className="w-full rounded-lg bg-[var(--color-primary)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {give.isPending ? ui("Sending…") : ui("Confirm & send")}
            </button>
            {notice && <div role={noticeType === "error" ? "alert" : "status"} aria-live={noticeType === "error" ? "assertive" : "polite"} aria-atomic="true" className={`flex items-center gap-2 rounded-lg border p-3 text-sm ${noticeType === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
              {noticeType === "success" ? <CheckCircle className="h-5 w-5 shrink-0 motion-safe:animate-[give-success-pop_420ms_ease-out]" aria-hidden="true" /> : <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />}
              <p>{notice}</p>
            </div>}
          </div>
        </details>
      )}

      {activeSection === "recognition" && giveWallets.length === 0 && !hasPendingGiveForCurrentAccount && (
        <p role="status" className="rounded-xl border border-dashed p-5 text-sm text-[var(--color-text-secondary)]">{ui("Recognition giving is not enabled for any of your point wallets.")}</p>
      )}

      {activeSection === "activity" && (
      <details open className="rounded-2xl border border-[var(--color-border)] p-4">
        <summary className="flex cursor-pointer list-none items-center gap-2">
          <History className="h-5 w-5 text-[var(--color-primary)]" />
          <h2 className="text-lg font-semibold">{ui("Recognition feed")}</h2>
        </summary>
        <div className="mt-3 flex items-center justify-between gap-3">
          <label
            className="text-sm font-medium"
            data-help={ui("All, Received, and Given show only your own recognition activity.")}
          >{ui("View")}<select
              className={`mt-1 ${controlClass}`}
              value={feedKind}
              onChange={(event) => {
                setFeedKind(event.target.value as "all" | "received" | "given");
                setFeedPage(1);
              }}
            >
              <option value="all">{ui("All my activity")}</option>
              <option value="received">{ui("Received by me")}</option>
              <option value="given">{ui("Given by me")}</option>
            </select>
          </label>
          <span className="text-xs text-[var(--color-text-secondary)]">
            Page {recognitionFeed.data?.page ?? 1} / {recognitionFeed.data?.totalPages ?? 1}
          </span>
        </div>
        <div className="mt-3 space-y-3">
          {recognitionFeed.isLoading ? <p role="status" className="text-sm text-[var(--color-text-secondary)]">{copy("Loading recognition activity…", "Đang tải hoạt động ghi nhận…")}</p> : recognitionFeed.isError ? <p role="alert" className="text-sm text-red-700">
            {copy("Could not load recognition activity.", "Chưa tải được hoạt động ghi nhận.")} {" "}
            <button type="button" disabled={recognitionFeed.isFetching} onClick={() => void recognitionFeed.refetch()} className="underline">{copy("Try again", "Thử lại")}</button>
          </p> : (recognitionFeed.data?.items ?? []).map((item) => {
            const amount = recognitionAmount(item);
            return (
              <article key={item.id} className="rounded-xl bg-[var(--color-surface-secondary)] p-3">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-semibold">{recognitionDirection(item.action)} {recognitionCounterpartyLabel(item.counterparty)}</span>
                  <span
                    className={`font-semibold ${amount >= 0 ? "text-green-600" : "text-red-600"}`}
                  >
                    {amount > 0 ? "+" : ""}
                    {amount.toLocaleString()} {item.pointType.unitLabel}
                  </span>
                </div>
                {item.message && <p className="mt-1 text-sm">{item.message}</p>}
                <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                  {item.categoryRef?.name ?? item.category ?? ui("Recognition")} ·{" "}
                  {new Date(item.createdAt).toLocaleString()}
                </p>
                <RecognitionTransactionDetails item={item} />
              </article>
            );
          })}
          {!recognitionFeed.isLoading && !recognitionFeed.isError && (recognitionFeed.data?.items ?? []).length === 0 && (
            <p className="text-sm text-[var(--color-text-secondary)]">{ui("No recognition activity yet.")}</p>
          )}
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <button
            type="button"
            disabled={feedPage <= 1}
            onClick={() => {
              setFeedPage((page) => page - 1);
            }}
            className="rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-sm disabled:opacity-40"
          >{ui("Previous")}</button>
          <button
            type="button"
            disabled={feedPage >= (recognitionFeed.data?.totalPages ?? 1)}
            onClick={() => {
              setFeedPage((page) => page + 1);
            }}
            className="rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-sm disabled:opacity-40"
          >{ui("Next")}</button>
        </div>
      </details>

      )}
    </div>
  );
}
