import { VoucherCode } from "../components/voucher-code";
import { ui } from "@/lib/ui-text";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle, Gift, ShoppingCart, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { ApiError, fetchApi, postApi } from "../lib/api-client";
import { createUuid } from "../lib/random-uuid";
import type { RedeemResult, RewardDetail as RewardDetailType } from "../types";
import { useCustomerCopy } from "../lib/customer-copy";

export default function RewardDetail() {
  const { t } = useTranslation(), copy = useCustomerCopy(), { id } = useParams<{ id: string }>();
  const navigate = useNavigate(), client = useQueryClient();
  const [amounts, setAmounts] = useState<Record<string,string>>({}), [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string; transactions?: RedeemResult["transactions"]; redemption?: RedeemResult["redemption"] } | null>(null);
  const loaded = useRef<string>(), request = useRef<{ signature: string; key: string }>();
  const query = useQuery({ queryKey: ["reward", id ?? ""], queryFn: () => fetchApi<RewardDetailType>(`/rewards/${id ?? ""}`) });
  const data = query.data, price = data?.creditPrice ?? data?.pointPrices?.[0]?.amount ?? data?.pointsCost ?? 0;
  useEffect(() => {
    if (!data || loaded.current === data.id) return;
    loaded.current = data.id;
    const defaults: Record<string,string> = {};
    let remaining = price;
    const wallets = [...(data.pointPrices ?? [])].sort((a,b) => Number(b.pointType.code === "R")-Number(a.pointType.code === "R"));
    for (const wallet of wallets) { const take = Math.min(remaining, wallet.availableBalance ?? 0); defaults[wallet.pointTypeId] = String(take); remaining -= take; }
    if (remaining && wallets[0]) defaults[wallets[0].pointTypeId] = String(Number(defaults[wallets[0].pointTypeId] ?? 0)+remaining);
    setAmounts(defaults);
  }, [data, price]);
  const payments = (data?.pointPrices ?? []).map((wallet) => ({ pointTypeId: wallet.pointTypeId, amount: Number(amounts[wallet.pointTypeId] || 0) })).filter((wallet) => wallet.amount > 0);
  const redeemedTotal = (result?.transactions ?? []).reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0);
  const redeem = useMutation({
    mutationFn: () => {
      const payload = { payments, ...(data?.rewardType === "CASH" ? { creditValueVersionId: data.creditValue?.id } : {}) };
      const signature = JSON.stringify({ rewardId: id, ...payload });
      if (request.current?.signature !== signature) request.current = { signature, key: createUuid() };
      return postApi<RedeemResult>(`/rewards/${id ?? ""}/redeem`, payload, { "Idempotency-Key": request.current.key });
    },
    onSuccess: async (response) => {
      const transactions = response.transactions?.length
        ? response.transactions
        : [{ ...response.transaction, pointTypeId: response.transaction.pointTypeId ?? payments[0]?.pointTypeId ?? "" }];
      setResult({ success: true, message: t("redeemSuccess"), transactions, redemption: response.redemption });
      setAmounts(Object.fromEntries((data?.pointPrices ?? []).map((wallet) => [wallet.pointTypeId, "0"])));
      setConfirm(false);
      await Promise.all([client.invalidateQueries({ queryKey: ["balance"] }), client.invalidateQueries({ queryKey: ["transactions"] }), client.invalidateQueries({ queryKey: ["credits"] }), client.invalidateQueries({ queryKey: ["reward-redemptions"] })]);
      window.dispatchEvent(new CustomEvent("loyaltyos:balance-updated"));
    },
    onError: (error: Error) => {
      setConfirm(false);
      const errors: Record<string, string> = {
        CASH_REDEMPTION_P_CREDIT_ONLY: copy("Cash vouchers accept P-credit only.", "Voucher tiền mặt chỉ sử dụng P-credit."),
        CASH_REDEMPTION_MAXIMUM_EXCEEDED: copy("This cash reward exceeds the maximum credits allowed per cash redemption.", "Phần thưởng tiền mặt vượt số credit tối đa được phép cho mỗi lần đổi."),
        CREDIT_VALUE_NOT_CONFIGURED: copy("Cash redemption is not configured yet.", "Chưa thiết lập giá trị credit để đổi voucher tiền mặt."),
        REWARD_PAYMENT_TOTAL_MISMATCH: copy("Wallet amounts must add up to the reward price.", "Tổng điểm từ các ví phải bằng giá phần thưởng."),
        POINT_INSUFFICIENT_BALANCE: copy("A selected wallet has insufficient credits.", "Một ví đã chọn không đủ điểm."),
        REWARD_UNIFIED_PRICE_REQUIRED: copy("HR needs to set one common credit price for this reward.", "HR cần thiết lập một giá credit chung cho phần thưởng này."),
        CASH_REDEMPTION_CURRENCY_MISMATCH: copy("The reward currency does not match the company credit policy. Please contact HR.", "Tiền tệ của phần thưởng chưa khớp chính sách công ty. Vui lòng liên hệ HR."),
        VOUCHER_CODES_EXHAUSTED: copy("This voucher has no available codes. Please contact HR.", "Voucher đã hết mã khả dụng. Vui lòng liên hệ HR."),
        REWARD_OUT_OF_STOCK: copy("This reward is out of stock.", "Phần thưởng này đã hết."),
        REDEMPTION_POLICY_NOT_CONFIGURED: copy("Your company has not configured the reward receipt cycle yet.", "Công ty chưa thiết lập kỳ và ngày nhận phần thưởng."),
        REDEMPTION_CYCLE_NOT_STARTED: copy("The redemption cycle has not started.", "Chưa bắt đầu kỳ đổi thưởng."),
      };
      setResult({ success: false, message: error instanceof ApiError && error.code === "CASH_REDEMPTION_QUOTE_CHANGED" ? copy("The credit value changed. Review the updated value before confirming again.", "Giá trị credit đã thay đổi. Hãy kiểm tra giá trị mới rồi xác nhận lại.") : error instanceof ApiError ? errors[error.code ?? ""] ?? error.message : error.message });
      void query.refetch();
    },
  });
  if (query.isLoading) return <p className="p-6">{ui("Loading…")}</p>;
  if (query.isError || !data) return <div className="p-6"><p role="alert">{copy("Unable to load this reward.", "Chưa tải được phần thưởng.")}</p><button onClick={() => void query.refetch()}>{ui("Try again")}</button></div>;
  const redemption = result?.success ? result.redemption : undefined;
  const snapshot = redemption?.metadata;
  const displayedName = result?.success && typeof snapshot?.rewardName === "string" ? snapshot.rewardName : data.name;
  const displayedRewardType = result?.success && typeof snapshot?.rewardType === "string" ? snapshot.rewardType : data.rewardType;
  const cash = displayedRewardType === "CASH", total = payments.reduce((sum,wallet) => sum+wallet.amount,0);
  const displayedPrice = result?.success ? redemption?.pointsSpent ?? price : price;
  const faceValueMinor = result?.success && snapshot?.faceValueMinor !== undefined ? snapshot.faceValueMinor : data.faceValueMinor;
  const deliveryInstructions = result?.success && snapshot?.deliveryInstructions !== undefined ? snapshot.deliveryInstructions : data.deliveryInstructions;
  const creditValueMinor = result?.success && snapshot?.creditValueMinor !== undefined ? snapshot.creditValueMinor : data.creditValue?.valueMinor;
  const currency = result?.success && redemption?.currency !== undefined
    ? redemption.currency
    : cash ? data.creditValue?.currency ?? data.currency : data.currency;
  const cashValueMinor = result?.success && redemption?.cashValueMinor !== undefined ? redemption.cashValueMinor : data.cashValueMinor;
  const receiptDate = result?.success
    ? snapshot?.receiptDate !== undefined ? snapshot.receiptDate : redemption?.receiptAt
      ? new Intl.DateTimeFormat("en-CA", { timeZone: snapshot?.timezone ?? "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(redemption.receiptAt))
      : data.schedule?.receiptDate
    : data.schedule?.receiptDate;
  const invalid = Object.values(amounts).some((amount) => amount !== "" && !/^\d+$/.test(amount));
  const insufficient = (data.pointPrices ?? []).some((wallet) => Number(amounts[wallet.pointTypeId] || 0) > (wallet.availableBalance ?? 0));
  const legacyUnequalPrice = data.creditPrice == null && new Set((data.pointPrices ?? []).map((wallet) => wallet.amount)).size > 1;
  const reason = legacyUnequalPrice ? copy("HR needs to set one common credit price for this reward.", "HR cần thiết lập một giá credit chung cho phần thưởng này.")
    : data.eligible === false ? data.reason ?? copy("Your account is not eligible for this reward.", "Tài khoản chưa đủ điều kiện đổi phần thưởng.")
    : data.stock !== null && data.stock <= 0 ? t("outOfStock")
    : invalid ? ui("Decimals and commas are not allowed. Enter a whole number.")
    : total !== price ? copy("Wallet amounts must add up to the reward price.", "Tổng điểm từ các ví phải bằng giá phần thưởng.")
    : insufficient ? copy("A selected wallet has insufficient credits.", "Một ví đã chọn không đủ điểm.")
    : cash && !data.creditValue ? copy("Cash redemption is not configured yet.", "Chưa thiết lập giá trị credit để đổi voucher tiền mặt.")
    : cash && data.maximumCashCredits != null && price > data.maximumCashCredits ? copy(`Maximum cash redemption: ${data.maximumCashCredits} credits.`, `Chỉ được dùng tối đa ${data.maximumCashCredits} credit để đổi voucher tiền mặt.`)
    : data.schedule?.stopped ? copy("The reward receipt schedule is stopped. Please wait for a new schedule.","Lịch phát thưởng đã dừng. Vui lòng chờ lịch mới.")
    : data.schedule?.exhausted ? copy("This receipt schedule has ended. Please wait for a new schedule.","Lịch phát thưởng đã kết thúc. Vui lòng chờ lịch mới.")
    : data.schedule?.configured === false ? copy("Your company has not configured the reward receipt cycle yet.", "Công ty chưa thiết lập kỳ và ngày nhận phần thưởng.")
    : data.schedule?.started === false ? copy("The redemption cycle has not started.", "Chưa bắt đầu kỳ đổi thưởng.") : "";
  const canRedeem = !reason && !result?.success;
  return <div className="mx-auto max-w-lg space-y-4 px-4 py-6"><button type="button" onClick={() => navigate(-1)} className="flex min-h-11 items-center gap-1 text-sm"><X className="h-4 w-4" />{t("cancel")}</button>
    {data.imageUrl ? <img src={data.imageUrl} alt={data.name} className="h-56 w-full rounded-2xl object-cover" /> : <div className="flex h-44 items-center justify-center rounded-2xl bg-[var(--color-surface-secondary)]"><Gift className="h-16 w-16" /></div>}
    <h1 className="text-2xl font-bold">{displayedName}</h1><p className="text-lg font-semibold">{copy("Price", "Giá")}: {displayedPrice.toLocaleString()} {cash ? "P-credit" : ui("credits")}</p>{data.description && <p>{data.description}</p>}
    <div className="space-y-3 rounded-xl border border-[var(--color-border)] p-4"><h2 className="font-semibold">{result?.success ? copy("Redemption balances", "Số dư sau khi đổi") : copy("Choose credits from each wallet", "Chọn số điểm từ từng ví")}</h2>{cash && <p className="text-sm">{copy("Cash vouchers accept P-credit only.", "Voucher tiền mặt chỉ sử dụng P-credit.")}</p>}{!cash && data.pointPrices?.some((wallet) => wallet.pointType.code === "P") && data.pointPrices?.some((wallet) => wallet.pointType.code === "R") && <p className="text-sm text-[var(--color-text-secondary)]">{ui("You can split the price between P-credit and R-credit.")}</p>}
      {(data.pointPrices ?? []).map((wallet) => {
        const walletResult = result?.transactions?.find((transaction) => transaction.pointTypeId === wallet.pointTypeId);
        const fallbackResult = result?.transactions?.length === 1 && payments.length === 1 ? result.transactions[0] : undefined;
        const balanceResult = walletResult ?? fallbackResult;
        if (result?.success && !balanceResult) return null;
        const balanceAfter = balanceResult?.balanceAfter;
        return <div key={wallet.pointTypeId} className="block text-sm"><p>{wallet.pointType.name} · {result?.success ? copy("Balance after redemption", "Số dư sau khi đổi") : copy("Available", "Hiện có")}: {(result?.success ? balanceAfter : wallet.availableBalance ?? 0)?.toLocaleString() ?? "—"} {wallet.pointType.unitLabel}</p>{result?.success ? balanceResult && <p className="text-xs text-[var(--color-text-secondary)]">{copy("Used", "Đã dùng")}: {Math.abs(balanceResult.amount).toLocaleString()} {wallet.pointType.unitLabel}</p> : <input aria-label={wallet.pointType.name} type="text" inputMode="numeric" disabled={redeem.isPending} value={amounts[wallet.pointTypeId] ?? "0"} onChange={(e) => { setAmounts({ ...amounts, [wallet.pointTypeId]: e.target.value }); setConfirm(false); }} className="mt-1 block w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2" />}</div>;
      })}
      {result?.success ? <p>{copy("Credits used", "Số credit đã dùng")}: {redeemedTotal.toLocaleString()}</p> : <p>{copy("Total", "Tổng")}: {total.toLocaleString()} / {price.toLocaleString()}</p>}
    </div>
    {cash && cashValueMinor != null && <div className="rounded-xl bg-[var(--color-surface-secondary)] p-4"><p className="font-semibold">{copy("Cash voucher value", "Giá trị voucher tiền mặt")}: {(cashValueMinor/100).toLocaleString()} {currency}</p>{creditValueMinor != null && <p className="text-xs">1 credit = {(creditValueMinor/100).toLocaleString()} {currency}</p>}</div>}
    {!cash && faceValueMinor != null && <p>{copy("Voucher value", "Giá trị voucher")}: {(faceValueMinor/100).toLocaleString()} {currency}</p>}
    {receiptDate && <p className="rounded-xl border p-3 text-sm">{copy("Scheduled receipt date", "Ngày nhận dự kiến")}: {receiptDate}</p>}{deliveryInstructions && <p className="text-sm">{deliveryInstructions}</p>}
    {!result?.success && reason && <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{reason}</p>}
    {result?.success && snapshot?.voucherCode && <VoucherCode code={snapshot.voucherCode} />}
    {result && <div role="alert" className={`flex gap-2 rounded-xl border p-3 ${result.success ? "text-green-700" : "text-red-700"}`}>{result.success ? <CheckCircle /> : <AlertTriangle />}<p>{result.message}</p></div>}
    {result?.success ? <button type="button" className="min-h-11 w-full rounded-xl border p-3" onClick={() => navigate("/rewards?section=active")}>{copy("View my rewards", "Xem phần thưởng của tôi")}</button> : confirm ? <div className="space-y-3 rounded-xl border p-4"><p>{t("redeemConfirm")}</p>{payments.map((payment) => <p key={payment.pointTypeId}>{data.pointPrices?.find((wallet) => wallet.pointTypeId === payment.pointTypeId)?.pointType.name}: −{payment.amount.toLocaleString()}</p>)}<div className="flex gap-3"><button type="button" className="min-h-11 flex-1 rounded-xl border p-3" disabled={redeem.isPending} onClick={() => setConfirm(false)}>{t("cancel")}</button><button type="button" className="min-h-11 flex-1 rounded-xl bg-[var(--color-primary)] p-3 text-white disabled:opacity-50" disabled={!canRedeem || redeem.isPending} onClick={() => redeem.mutate()}>{redeem.isPending ? ui("Submitting…") : copy("Confirm redemption", "Xác nhận đổi thưởng")}</button></div></div> : <button type="button" className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] p-3 text-white disabled:opacity-40" disabled={!canRedeem} onClick={() => setConfirm(true)}><ShoppingCart className="h-5 w-5" />{copy("Review redemption", "Xem lại lượt đổi")}</button>}
  </div>;
}
