import { useQuery } from "@tanstack/react-query";

import { fetchApi } from "../lib/api-client";
import { useCustomerCopy } from "../lib/customer-copy";

interface CreditPolicyResponse {
  policy: {
    announcement: string | null;
    yearlyGiveCapP: number | null;
    yearlyGiveCapR: number | null;
    maximumCashCredits: number | null;
    redemptionCycleMonths: number;
    updatedAt: string | null;
    receiptSchedule?: { startsOn?: string | null } | null;
  };
  creditValue: { valueMinor: number; currency: string } | null;
  schedule: { receiptDate: string | null; started?: boolean; stopped?: boolean; exhausted?: boolean };
}

export function ProgramPolicyNotice() {
  const copy = useCustomerCopy();
  const query = useQuery({
    queryKey: ["credit-policy"],
    queryFn: () => fetchApi<CreditPolicyResponse>("/credit-policy"),
    refetchOnMount: "always",
    refetchInterval: 60_000,
  });

  if (query.isLoading) {
    return <p role="status" className="text-sm text-[var(--color-text-secondary)]">{copy("Loading program policy…", "Đang tải chính sách chương trình…")}</p>;
  }

  if (query.isError) {
    return (
      <aside role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        <p>{copy("Program policy could not be loaded.", "Chưa tải được chính sách chương trình.")}</p>
        <button type="button" disabled={query.isFetching} onClick={() => void query.refetch()} className="mt-1 min-h-10 underline">
          {copy("Try again", "Thử lại")}
        </button>
      </aside>
    );
  }

  const data = query.data;
  if (!data || (!data.policy.announcement && !data.policy.redemptionCycleMonths && !data.schedule.receiptDate && !data.schedule.stopped && !data.schedule.exhausted && !data.creditValue && data.policy.yearlyGiveCapP == null && data.policy.yearlyGiveCapR == null && data.policy.maximumCashCredits == null)) return null;

  return (
    <aside className="space-y-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)] p-4 text-sm">
      <h2 className="font-semibold">{copy("Program policy", "Chính sách chương trình")}</h2>
      {data.policy.announcement && <p>{data.policy.announcement}</p>}
      {data.creditValue && <p>1 credit = {(data.creditValue.valueMinor / 100).toLocaleString()} {data.creditValue.currency}</p>}
      {data.schedule.exhausted && <p>{copy("The one-time receipt schedule has ended. Please wait for a new schedule.","Lịch phát thưởng một lần đã kết thúc. Vui lòng chờ lịch mới.")}</p>}
      {data.schedule.stopped && <p>{copy("Receipt schedule stopped. New redemptions are paused; HR will review existing unused rewards.","Lịch phát thưởng đã dừng. Tạm ngừng đổi thưởng mới; HR sẽ xử lý các phần thưởng chưa sử dụng.")}</p>}
      {data.schedule.started===false && data.policy.receiptSchedule?.startsOn && <p>{copy("Redemption opens on","Bắt đầu đổi thưởng từ ngày")}: {data.policy.receiptSchedule.startsOn}</p>}
      {data.schedule.receiptDate && <p>{copy("Reward receipt date", "Ngày nhận phần thưởng")}: {data.schedule.receiptDate}. {data.schedule.started!==false && copy("Redemption remains open throughout the cycle.", "Bạn có thể đổi thưởng trong suốt kỳ.")}</p>}
      {data.policy.yearlyGiveCapP != null && <p>{copy("P-credit yearly Give limit", "Giới hạn Give P-credit mỗi năm")}: {data.policy.yearlyGiveCapP.toLocaleString()}</p>}
      {data.policy.yearlyGiveCapR != null && <p>{copy("R-credit yearly Give limit", "Giới hạn Give R-credit mỗi năm")}: {data.policy.yearlyGiveCapR.toLocaleString()}</p>}
      {data.policy.maximumCashCredits != null && <p>{copy("Maximum per cash redemption", "Điểm tối đa cho mỗi lần đổi voucher tiền mặt")}: {data.policy.maximumCashCredits.toLocaleString()} P-credit. {copy("Cash vouchers use P-credit only.", "Voucher tiền mặt chỉ sử dụng P-credit.")}</p>}
      {data.policy.updatedAt && <p className="text-xs text-[var(--color-text-secondary)]">{copy("Policy updated", "Cập nhật chính sách")}: {new Date(data.policy.updatedAt).toLocaleString()}</p>}
    </aside>
  );
}
