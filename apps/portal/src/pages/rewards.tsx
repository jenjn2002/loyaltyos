import { VoucherCode } from "../components/voucher-code";
import { ProgramPolicyNotice } from "../components/program-policy-notice";
import { ui } from "@/lib/ui-text";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Gift, Heart, Search as SearchIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";

import { ApiError, fetchApi } from "../lib/api-client";
import { useCustomerCopy } from "../lib/customer-copy";
import type { MemberRewardRedemption, PaginatedResponse, Reward } from "../types";

function useWishlist() {
  const read = (): string[] => {
    try {
      return JSON.parse(localStorage.getItem("loyaltyos-wishlist") ?? "[]") as string[];
    } catch {
      return [];
    }
  };

  const toggle = (id: string) => {
    const list = read();
    const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
    localStorage.setItem("loyaltyos-wishlist", JSON.stringify(next));
    window.dispatchEvent(new CustomEvent("loyaltyos:wishlist-updated"));
  };

  const removeUnavailable = (ids: string[]) => {
    const removed = new Set(ids);
    const next = read().filter((id) => !removed.has(id));
    localStorage.setItem("loyaltyos-wishlist", JSON.stringify(next));
    window.dispatchEvent(new CustomEvent("loyaltyos:wishlist-updated"));
  };

  return { read, toggle, removeUnavailable };
}

const WISHLIST_PAGE_SIZE = 24;
const COMPANY_TIMEZONE = "Asia/Ho_Chi_Minh";

export default function Rewards() {
  const { t } = useTranslation();
  const copy = useCustomerCopy();
  const [searchParams] = useSearchParams();
  const wishlist = useWishlist();
  const queryClient = useQueryClient();
  const [receiptClock, setReceiptClock] = useState(Date.now());
  useEffect(() => { const timer = window.setInterval(() => setReceiptClock(Date.now()), 30000); return () => window.clearInterval(timer); }, []);
  const [useError, setUseError] = useState("");
  const [useSuccess, setUseSuccess] = useState("");
  const [voucherInputs, setVoucherInputs] = useState<Record<string, { purchaseAmount?: string; channel?: string }>>({});
  const useReward = useMutation({
    mutationFn: (id: string) => fetchApi(`/members/me/reward-redemptions/${id}/use`, { method: "POST", body: JSON.stringify({ ...(voucherInputs[id]?.purchaseAmount ? { purchaseAmount: Number(voucherInputs[id]?.purchaseAmount) } : {}), ...(voucherInputs[id]?.channel ? { channel: voucherInputs[id]?.channel } : {}) }) }),
    onSuccess: async () => {
      setUseError("");
      setUseSuccess(copy("Reward marked as used.", "Phần thưởng đã được đánh dấu là đã sử dụng."));
      await queryClient.invalidateQueries({ queryKey: ["reward-redemptions"] });
    },
    onError: (error: Error) => {
      setUseError(error instanceof ApiError && error.code === "REWARD_NOT_AVAILABLE_TO_USE"
        ? copy("This reward is not ready to use yet. Check its receipt date.", "Phần thưởng chưa thể sử dụng. Hãy kiểm tra ngày nhận.") : error.message);
      if (error instanceof ApiError && error.status === 409) void queryClient.invalidateQueries({queryKey:["reward-redemptions"]});
    },
  });

  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [redemptionView, setRedemptionView] = useState<"active" | "history">(() => searchParams.get("section") === "history" ? "history" : "active");
  const [activeRedemptionPage, setActiveRedemptionPage] = useState(1);
  const [historyRedemptionPage, setHistoryRedemptionPage] = useState(1);
  const [historyStatus, setHistoryStatus] = useState<"" | "FULFILLED" | "CANCELLED">("");
  const redemptionPage = redemptionView === "active" ? activeRedemptionPage : historyRedemptionPage;
  const [wishlistOnly, setWishlistOnly] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => wishlist.read());

  useEffect(() => {
    const handler = () => {
      setWishlistIds(wishlist.read());
      setPage(1);
    };
    window.addEventListener("loyaltyos:wishlist-updated", handler);
    return () => {
      window.removeEventListener("loyaltyos:wishlist-updated", handler);
    };
  }, []);

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["rewards", "catalog", category, search, page, wishlistOnly, wishlistOnly ? wishlistIds : []],
    queryFn: () => {
      const params = new URLSearchParams({
        isActive: "true",
        page: wishlistOnly ? "1" : String(page),
        pageSize: String(WISHLIST_PAGE_SIZE),
      });
      if (category && !wishlistOnly) params.set("category", category);
      if (search.trim()) params.set("search", search.trim());
      if (wishlistOnly) {
        const pageIds = wishlistIds.slice((page - 1) * WISHLIST_PAGE_SIZE, page * WISHLIST_PAGE_SIZE);
        params.set("ids", pageIds.join(","));
      }
      return fetchApi<PaginatedResponse<Reward>>(`/rewards?${params.toString()}`);
    },
  });

  const rewards = useMemo(() => {
    const items = data?.items ?? [];
    if (wishlistOnly) return items.filter((r) => wishlistIds.includes(r.id));
    return items;
  }, [data, wishlistOnly, wishlistIds]);

  useEffect(() => {
    // A search result only proves a reward did not match the search, not that it
    // is unavailable. Never remove saved rewards from a filtered/in-flight page.
    if (!wishlistOnly || !data || search.trim() || isFetching) return;
    const pageIds = wishlistIds.slice((page - 1) * WISHLIST_PAGE_SIZE, page * WISHLIST_PAGE_SIZE);
    if (pageIds.length === 0) return;
    const availableIds = new Set(data.items.map((reward) => reward.id));
    const unavailableIds = pageIds.filter((id) => !availableIds.has(id));
    if (unavailableIds.length > 0) wishlist.removeUnavailable(unavailableIds);
  }, [data, page, wishlist, wishlistIds, wishlistOnly, search, isFetching]);

  const categories = useQuery({
    queryKey: ["rewards", "categories"],
    queryFn: () => fetchApi<string[]>("/rewards/categories"),
  });

  const redemptions = useQuery({
    queryKey: ["reward-redemptions", "me", redemptionView, historyStatus, redemptionPage],
    queryFn: () => {
      const params = new URLSearchParams({ view: redemptionView, page: String(redemptionPage), pageSize: "10" });
      if (redemptionView === "history" && historyStatus) params.set("status", historyStatus);
      return fetchApi<PaginatedResponse<MemberRewardRedemption>>(`/members/me/reward-redemptions?${params.toString()}`);
    },
    refetchInterval: redemptionView === "active" ? 60_000 : false,
  });

  useEffect(() => {
    const totalPages = redemptions.data?.totalPages;
    if (totalPages === undefined) return;
    const lastAvailablePage = Math.max(1, totalPages);
    if (redemptionPage <= lastAvailablePage) return;
    if (redemptionView === "active") setActiveRedemptionPage(lastAvailablePage);
    else setHistoryRedemptionPage(lastAvailablePage);
  }, [redemptionPage, redemptionView, redemptions.data?.totalPages]);

  const redemptionPageOutOfRange = Boolean(
    redemptions.data && redemptionPage > Math.max(1, redemptions.data.totalPages),
  );

  return (
    <div className="mx-auto max-w-lg space-y-4 px-4 py-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t("rewardsAvailable")}</h1>
        <button
          type="button"
          onClick={() => {
            setPage(1);
            setWishlistOnly(!wishlistOnly);
          }}
          className={`rounded-lg p-2 transition-colors ${
            wishlistOnly
              ? "bg-[var(--color-primary)] text-white"
              : "text-[var(--color-text-secondary)]"
          }`}
          aria-pressed={wishlistOnly}
          aria-label={wishlistOnly ? copy("Show all rewards", "Hiện tất cả phần thưởng") : copy("Show saved rewards", "Hiện phần thưởng đã lưu")}
        >
          <Heart className="h-5 w-5" fill={wishlistOnly ? "white" : "none"} />
        </button>
      </div>

      <ProgramPolicyNotice />

      {useSuccess && <p role="status" aria-live="polite" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{useSuccess}</p>}
      {useError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{useError}</p>}
      <section id="my-rewards" aria-labelledby="my-rewards-heading" className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <h2 id="my-rewards-heading" className="text-lg font-semibold">{copy("My redeemed rewards", "Phần thưởng đã đổi của tôi")}</h2>
          <div className="mt-3 space-y-2">
            <div role="group" aria-label={copy("Redemption view", "Chế độ xem phần thưởng đã đổi")} className="flex gap-2">
              <button type="button" aria-pressed={redemptionView === "active"} onClick={() => { setRedemptionView("active"); setActiveRedemptionPage(1); }} className={`min-h-10 rounded-full px-4 text-sm ${redemptionView === "active" ? "bg-[var(--color-primary)] text-white" : "border border-[var(--color-border)]"}`}>{copy("Active", "Đang dùng")}</button>
              <button type="button" aria-pressed={redemptionView === "history"} onClick={() => { setRedemptionView("history"); setHistoryRedemptionPage(1); setHistoryStatus(""); }} className={`min-h-10 rounded-full px-4 text-sm ${redemptionView === "history" ? "bg-[var(--color-primary)] text-white" : "border border-[var(--color-border)]"}`}>{copy("History", "Lịch sử")}</button>
            </div>
            {redemptionView === "history" && <label className="flex items-center gap-2 text-sm">
              <span>{copy("Status", "Trạng thái")}</span>
              <select aria-label={copy("History status", "Trạng thái lịch sử")} value={historyStatus} onChange={(event) => { setHistoryStatus(event.target.value as typeof historyStatus); setHistoryRedemptionPage(1); }} className="min-h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2">
                <option value="">{copy("All history", "Tất cả lịch sử")}</option>
                <option value="FULFILLED">{copy("Used", "Đã sử dụng")}</option>
                <option value="CANCELLED">{copy("Cancelled", "Đã hủy")}</option>
              </select>
            </label>}
            {redemptions.isLoading || redemptionPageOutOfRange ? <p role="status" className="text-sm text-[var(--color-text-secondary)]">{copy("Loading your rewards…", "Đang tải phần thưởng của bạn…")}</p>
            : redemptions.isError ? <div role="alert" className="text-sm text-red-700">
              <p>{copy("Unable to load your redeemed rewards.", "Chưa tải được phần thưởng đã đổi.")}</p>
              <button type="button" disabled={redemptions.isFetching} onClick={() => void redemptions.refetch()} className="mt-1 min-h-11 underline">{copy("Try again", "Thử lại")}</button>
            </div>
            : (redemptions.data?.items.length ?? 0) === 0 ? (
              <p className="text-sm text-[var(--color-text-secondary)]">{redemptionView === "active" ? copy("You have no active rewards to use.", "Bạn không có phần thưởng nào đang chờ sử dụng.") : copy("You have no completed reward history yet.", "Bạn chưa có lịch sử phần thưởng đã hoàn tất.")}</p>
            ) : (
              redemptions.data!.items.map((redemption) => (
                <div
                  key={redemption.id}
                  className="flex flex-col gap-3 rounded-lg bg-[var(--color-surface-secondary)] p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{redemption.reward.name}</p>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {redemption.payments?.length ? redemption.payments.map((payment) => `${payment.amount.toLocaleString()} ${payment.pointType.unitLabel}`).join(" + ") : `${redemption.pointsSpent.toLocaleString()} ${redemption.pointType?.unitLabel ?? "credits"}`} · {copy("Redeemed at", "Đổi thưởng lúc")}: {new Date(redemption.redeemedAt).toLocaleString(undefined, { timeZone: COMPANY_TIMEZONE })}
                    </p>
                    {redemption.voucherCoupon && <><VoucherCode code={redemption.voucherCoupon.code} />
                      <p className="text-xs">{redemption.voucherCoupon.discountType}{redemption.voucherCoupon.discountValue != null ? ` · ${redemption.voucherCoupon.discountValue.toLocaleString()}` : ""}</p>
                      {redemption.voucherCoupon.expiresAt && <p className="text-xs">{copy("Code expires", "Hạn sử dụng mã")}: {new Date(redemption.voucherCoupon.expiresAt).toLocaleString(undefined,{timeZone:COMPANY_TIMEZONE})}</p>}
                      {redemption.fulfillmentStatus === "PENDING" && <>
                        {Boolean(redemption.voucherCoupon.minPurchase) && <label className="mt-2 block text-xs">{copy("Purchase amount", "Giá trị đơn hàng")} ({copy("Minimum", "Tối thiểu")}: {redemption.voucherCoupon.minPurchase?.toLocaleString()})<input aria-label={`${copy("Purchase amount", "Giá trị đơn hàng")} ${redemption.id}`} type="number" min={redemption.voucherCoupon.minPurchase ?? 0} value={voucherInputs[redemption.id]?.purchaseAmount ?? ""} onChange={e=>setVoucherInputs(current=>({...current,[redemption.id]:{...current[redemption.id],purchaseAmount:e.target.value}}))} className="mt-1 block w-full rounded border bg-[var(--color-surface)] p-2" /></label>}
                        {Boolean(redemption.voucherCoupon.channels.length) && <label className="mt-2 block text-xs">{copy("Use channel", "Kênh sử dụng")}<select aria-label={`${copy("Use channel", "Kênh sử dụng")} ${redemption.id}`} value={voucherInputs[redemption.id]?.channel ?? ""} onChange={e=>setVoucherInputs(current=>({...current,[redemption.id]:{...current[redemption.id],channel:e.target.value}}))} className="mt-1 block w-full rounded border bg-[var(--color-surface)] p-2"><option value="">{copy("Choose a channel", "Chọn kênh")}</option>{redemption.voucherCoupon.channels.map(channel=><option key={channel} value={channel}>{channel}</option>)}</select></label>}
                        {!redemption.voucherCoupon.isActive && <p className="text-red-600">{copy("This code is inactive. Please contact HR.", "Mã này đã bị tắt. Vui lòng liên hệ HR.")}</p>}
                      </>}
                    </>}
                    {redemption.reward.rewardType && <p className="text-xs text-[var(--color-text-secondary)]">{redemption.reward.rewardType}</p>}
                    {redemption.reward.faceValueMinor != null && <p className="text-xs text-[var(--color-text-secondary)]">{copy("Reward value", "Giá trị phần thưởng")}: {(redemption.reward.faceValueMinor / 100).toLocaleString()} {redemption.currency}</p>}
                    {redemption.reward.deliveryInstructions && <p className="text-xs text-[var(--color-text-secondary)]">{redemption.reward.deliveryInstructions}</p>}
                    {redemption.fulfilledAt && <p className="text-xs text-[var(--color-text-secondary)]">{copy("Used at", "Đã dùng lúc")}: {new Date(redemption.fulfilledAt).toLocaleString(undefined, { timeZone: COMPANY_TIMEZONE })}</p>}
                    {redemption.cancelledAt && <p className="text-xs text-[var(--color-text-secondary)]">{copy("Cancelled at", "Đã hủy lúc")}: {new Date(redemption.cancelledAt).toLocaleString(undefined, { timeZone: COMPANY_TIMEZONE })}</p>}
                    {redemption.receiptSchedule?.status === "STOPPED" && redemption.receiptDecision !== "CONTINUE" && redemption.fulfillmentStatus === "PENDING" && <p className="text-sm text-amber-700">{copy("This receipt schedule was stopped. HR will confirm delivery or cancel and refund your credits.","Lịch nhận thưởng đã dừng. HR sẽ xác nhận tiếp tục phát thưởng hoặc hủy và hoàn điểm cho bạn.")}</p>}
                    {redemption.fulfillmentStatus === "CANCELLED" && <p className="text-sm">{copy("Credits refunded to the original wallets. Check your wallet for batch expiry dates.","Điểm đã được hoàn về các ví ban đầu. Xem hạn từng lô trong ví của bạn.")}</p>}
                    {redemption.receiptAt && <p className="text-xs text-[var(--color-text-secondary)]">{copy("Receipt date", "Ngày nhận")}: {new Date(redemption.receiptAt).toLocaleDateString(undefined, { timeZone: COMPANY_TIMEZONE })}</p>}
                    {redemption.fulfillmentStatus === "PENDING" && redemption.receiptAt && new Date(redemption.receiptAt).getTime() > receiptClock && <p className="text-xs text-[var(--color-text-secondary)]">{copy("Available to use on the receipt date.", "Có thể sử dụng từ ngày nhận.")}</p>}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                    {redemption.documentNumber && <p className="break-all text-xs">{redemption.documentNumber}</p>}
                    {redemption.cashValueMinor != null && <p>{(redemption.cashValueMinor / 100).toLocaleString()} {redemption.currency}</p>}
                    {redemption.fulfillmentStatus === "PENDING"
                      ? <button type="button" disabled={useReward.isPending || Boolean(redemption.receiptSchedule?.status === "STOPPED" && redemption.receiptDecision !== "CONTINUE") || Boolean(redemption.voucherCoupon && (!redemption.voucherCoupon.isActive || (redemption.voucherCoupon.expiresAt && new Date(redemption.voucherCoupon.expiresAt).getTime() <= receiptClock) || (redemption.voucherCoupon.minPurchase && Number(voucherInputs[redemption.id]?.purchaseAmount ?? 0) < redemption.voucherCoupon.minPurchase) || (redemption.voucherCoupon.channels.length && !voucherInputs[redemption.id]?.channel))) || Boolean(redemption.receiptAt && new Date(redemption.receiptAt).getTime() > receiptClock)} onClick={() => { setUseSuccess(""); setUseError(""); useReward.mutate(redemption.id); }} className="min-h-11 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-white disabled:opacity-50">{copy("Mark as used", "Đánh dấu đã sử dụng")}</button>
                      : <span className="rounded-full border border-[var(--color-border)] px-3 py-1 text-xs font-medium">{redemption.fulfillmentStatus === "FULFILLED" ? copy("Used", "Đã sử dụng") : copy("Cancelled", "Đã hủy")}</span>}
                  </div>
                </div>
              ))
            )}
          </div>
          {(redemptions.data?.totalPages ?? 0) > 1 && (
            <div className="mt-3 flex items-center justify-between text-sm">
              <button type="button" disabled={redemptionPage <= 1} onClick={() => redemptionView === "active" ? setActiveRedemptionPage((value) => value - 1) : setHistoryRedemptionPage((value) => value - 1)} className="text-[var(--color-primary)] underline disabled:opacity-40">{t("previous")}</button>
              <span>{redemptionPage} / {redemptions.data?.totalPages}</span>
              <button type="button" disabled={redemptionPage >= (redemptions.data?.totalPages ?? 1)} onClick={() => redemptionView === "active" ? setActiveRedemptionPage((value) => value + 1) : setHistoryRedemptionPage((value) => value + 1)} className="text-[var(--color-primary)] underline disabled:opacity-40">{t("next")}</button>
            </div>
          )}
      </section>

      <h2 className="text-lg font-semibold">{copy("Browse rewards", "Khám phá phần thưởng")}</h2>
      <label className="relative block" htmlFor="reward-catalog-search">
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-secondary)]" aria-hidden="true" />
        <input
          id="reward-catalog-search"
          type="search"
          value={search}
          onChange={(event) => { setSearch(event.target.value); setPage(1); }}
          placeholder={copy("Search rewards", "Tìm kiếm phần thưởng")}
          className="min-h-11 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] py-2 pl-10 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
        />
      </label>

      {!wishlistOnly && categories.data && categories.data.length > 0 && (
        <div className="flex gap-2 overflow-x-auto" role="group" aria-label={t("filterAll")}>
          <button
            type="button"
            aria-pressed={category === ""}
            onClick={() => {
              setCategory("");
              setPage(1);
            }}
            className={`min-h-10 shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              category === ""
                ? "bg-[var(--color-primary)] text-white"
                : "border border-[var(--color-border)] text-[var(--color-text-secondary)]"
            }`}
          >
            {t("filterAll")}
          </button>
          {categories.data.map((cat) => (
            <button
              key={cat}
              type="button"
              aria-pressed={category === cat}
              onClick={() => {
                setCategory(cat);
                setPage(1);
              }}
              className={`min-h-10 shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                category === cat
                  ? "bg-[var(--color-primary)] text-white"
                  : "border border-[var(--color-border)] text-[var(--color-text-secondary)]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-2 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-48 animate-pulse rounded-xl bg-[var(--color-surface-secondary)]"
            />
          ))}
        </div>
      ) : isError ? (
        <div role="alert" className="rounded-xl border border-[var(--color-border)] p-4 text-sm">
          <p>{copy("Unable to load rewards.", "Chưa tải được danh sách phần thưởng.")}</p>
          <button type="button" disabled={isFetching} onClick={() => void refetch()} className="min-h-11 underline">{copy("Try again", "Thử lại")}</button>
        </div>
      ) : rewards.length === 0 ? (
        <div className="py-12 text-center text-[var(--color-text-secondary)]">
          <Gift className="mx-auto h-12 w-12" aria-hidden="true" />
          <p className="mt-2">{wishlistOnly && wishlistIds.length === 0
            ? copy("No saved rewards yet. Tap the heart on a reward to save it.", "Bạn chưa lưu phần thưởng nào. Nhấn biểu tượng trái tim để lưu phần thưởng.")
            : copy("No rewards match these filters.", "Không có phần thưởng phù hợp với bộ lọc này.")}</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {rewards.map((reward) => {
            const isWishlisted = wishlistIds.includes(reward.id);
            return (
              <div
                key={reward.id}
                className="relative rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)] p-3 transition-shadow hover:shadow-md"
              >
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    wishlist.toggle(reward.id);
                  }}
                  className="absolute right-2 top-2 z-10 rounded-full bg-[var(--color-surface)] p-1 shadow-sm"
                  aria-label={isWishlisted ? t("favorites") : t("wishlist")}
                >
                  <Heart
                    className="h-4 w-4"
                    fill={isWishlisted ? "var(--color-primary)" : "none"}
                    color={isWishlisted ? "var(--color-primary)" : "currentColor"}
                  />
                </button>
                <Link to={`/rewards/${reward.id}`}>
                  {reward.imageUrl ? (
                    <img
                      src={reward.imageUrl}
                      alt=""
                      className="mx-auto h-24 w-full rounded-lg object-cover"
                    />
                  ) : (
                    <div className="mx-auto flex h-24 w-full items-center justify-center rounded-lg bg-[var(--color-border)]">
                      <Gift
                        className="h-10 w-10 text-[var(--color-text-secondary)]"
                        aria-hidden="true"
                      />
                    </div>
                  )}
                  <p className="mt-2 truncate text-sm font-medium">{reward.name}</p>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--color-primary)]">
                      {reward.pointPrices?.[0]
                        ? `${(reward.creditPrice ?? reward.pointPrices[0].amount).toLocaleString()} ${ui("credits")}`
                        : `${reward.pointsCost.toLocaleString()} ${t("pointsCost")}`}
                    </span>
                    {reward.stock !== null && reward.stock <= 0 && (
                      <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs text-red-600">
                        {t("outOfStock")}
                      </span>
                    )}
                  </div>
                  {reward.rewardType === "CASH" && <p className="mt-1 text-[10px] text-[var(--color-text-secondary)]">{copy("Cash voucher · P-credit only", "Voucher tiền mặt · chỉ dùng P-credit")}{reward.faceValueMinor != null && reward.currency ? ` · ${(reward.faceValueMinor / 100).toLocaleString()} ${reward.currency}` : ""}</p>}
                </Link>
              </div>
            );
          })}
        </div>
      )}

      {data && (wishlistOnly ? Math.ceil(wishlistIds.length / WISHLIST_PAGE_SIZE) : data.totalPages) > 1 && (
        <div className="flex items-center justify-between text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="text-[var(--color-primary)] underline disabled:opacity-40">{t("previous")}</button>
          <span>{page} / {wishlistOnly ? Math.ceil(wishlistIds.length / WISHLIST_PAGE_SIZE) : data.totalPages}</span>
          <button type="button" disabled={page >= (wishlistOnly ? Math.ceil(wishlistIds.length / WISHLIST_PAGE_SIZE) : data.totalPages)} onClick={() => setPage((value) => value + 1)} className="text-[var(--color-primary)] underline disabled:opacity-40">{t("next")}</button>
        </div>
      )}

    </div>
  );
}
