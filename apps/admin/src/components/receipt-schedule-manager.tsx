import {
  receiptCyclePeriod,
  upcomingReceiptCycles,
  type ReceiptCyclePeriod,
} from "@loyaltyos/core/receipt-calendar";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { fetchApi } from "@/lib/api-client";
import { useAdminCapability } from "@/lib/admin-permissions";
import { companyDateString, formatCompanyDate } from "@/lib/company-time";
import { createUuid } from "@/lib/random-uuid";
import { ui } from "@/lib/ui-text";

type Schedule = {
  id: string;
  firstReceiptDate: string;
  startsOn?: string | null;
  endsOn?: string | null;
  receiptMonth?: number | null;
  receiptDay?: number | null;
  firstPeriod?: ReceiptCyclePeriod | null;
  upcomingPeriods?: ReceiptCyclePeriod[];
  repeatIntervalMonths: number;
  status: "ACTIVE" | "STOPPED";
  nextDates: string[];
  stopReason: string | null;
  pendingDecisions: number;
};
type RefundLot = {
  key: string;
  code: string;
  amount: number;
  originalExpiresAt: string | null;
  needsNewExpiry: boolean;
};
type Redemption = {
  id: string;
  documentNumber: string | null;
  rewardName: string;
  member: { firstName: string | null; lastName: string | null; email: string | null };
  pointsSpent: number;
  receiptAt: string | null;
  redeemedAt: string;
  fulfillmentStatus: string;
  receiptDecision: string | null;
  refundLots: RefundLot[];
};
type Page<T> = {
  items: T[];
  page: number;
  totalPages: number;
  total: number;
  activeScheduleId?: string | null;
};
const repeats = [
  [0, "Does not repeat"],
  [1, "Monthly"],
  [3, "Quarterly"],
  [6, "Semiannually"],
  [12, "Annually"],
] as const;
const monthLabel = (month: number) => ui("Month {number}").replace("{number}", String(month));
export function ReceiptScheduleManager() {
  const client = useQueryClient();
  const canManage = useAdminCapability("point_type.manage"),
    canReview = useAdminCapability("reward.view"),
    canDecide = useAdminCapability("reward.manage"),
    canRefund = useAdminCapability("wallet.adjust") && canDecide;
  const [page, setPage] = useState(1),
    [startsOn, setStartsOn] = useState(""),
    [endsOn, setEndsOn] = useState(""),
    [receiptMonth, setReceiptMonth] = useState(1),
    [receiptDay, setReceiptDay] = useState("25"),
    [repeat, setRepeat] = useState(1),
    [notice, setNotice] = useState("");
  const [stopId, setStopId] = useState<string | null>(null),
    [stopReason, setStopReason] = useState("");
  const [review, setReview] = useState<Schedule | null>(null),
    [reviewPage, setReviewPage] = useState(1),
    [unresolved, setUnresolved] = useState(true);
  const [decision, setDecision] = useState<{
      row: Redemption;
      action: "continue" | "cancel";
    } | null>(null),
    [reason, setReason] = useState(""),
    [expiry, setExpiry] = useState<Record<string, string>>({});
  const request = useRef<{ signature: string; key: string } | null>(null);
  const schedules = useQuery({
    queryKey: ["receipt-schedules", page],
    queryFn: () =>
      fetchApi<Page<Schedule>>(`/admin/reward-receipt-schedules?page=${page}&pageSize=10`),
    refetchInterval: 60_000,
  });
  const rows = useQuery({
    queryKey: ["receipt-schedule-redemptions", review?.id, reviewPage, unresolved],
    queryFn: () =>
      fetchApi<Page<Redemption>>(
        `/admin/reward-receipt-schedules/${review!.id}/redemptions?page=${reviewPage}&pageSize=10&unresolved=${unresolved}`,
      ),
    enabled: Boolean(review) && canReview,
  });
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ["receipt-schedules"] }),
      client.invalidateQueries({ queryKey: ["receipt-schedule-redemptions"] }),
      client.invalidateQueries({ queryKey: ["program-book"] }),
      client.invalidateQueries({ queryKey: ["credit-policy"] }),
      client.invalidateQueries({ queryKey: ["reward-redemptions"] }),
    ]);
  const create = useMutation({
    mutationFn: () => {
      const signature = JSON.stringify([startsOn, endsOn, repeat, receiptMonth, receiptDay]);
      if (request.current?.signature !== signature)
        request.current = { signature, key: createUuid() };
      return fetchApi("/admin/reward-receipt-schedules", {
        method: "POST",
        body: JSON.stringify({
          startsOn,
          endsOn: repeat ? null : endsOn,
          receiptMonth: repeat ? receiptMonth : null,
          receiptDay: repeat ? Number(receiptDay) : null,
          repeatIntervalMonths: repeat,
          requestKey: request.current.key,
        }),
      });
    },
    onSuccess: async () => {
      setNotice(ui("Receipt schedule created."));
      setStartsOn("");
      setEndsOn("");
      request.current = null;
      setPage(1);
      await refresh();
    },
    onError: (error: Error) => setNotice(error.message),
  });
  const stop = useMutation({
    mutationFn: () =>
      fetchApi<Schedule>(`/admin/reward-receipt-schedules/${stopId}/stop`, {
        method: "POST",
        body: JSON.stringify({ reason: stopReason }),
      }),
    onSuccess: async (schedule) => {
      setStopId(null);
      setStopReason("");
      setNotice(
        ui(
          "Schedule stopped. Review each unused redemption to continue payment or cancel and refund.",
        ),
      );
      await refresh();
      if (canReview) {
        setReview({ ...schedule, nextDates: [], pendingDecisions: 0 });
        setReviewPage(1);
        setUnresolved(true);
      }
    },
    onError: (error: Error) => setNotice(error.message),
  });
  const decide = useMutation({
    mutationFn: () =>
      fetchApi(
        `/admin/reward-receipt-schedules/${review!.id}/redemptions/${decision!.row.id}/${decision!.action}`,
        {
          method: "POST",
          body: JSON.stringify({
            reason,
            ...(decision!.action === "cancel"
              ? {
                  expiryOverrides: decision!.row.refundLots
                    .filter((lot) => lot.needsNewExpiry)
                    .map((lot) => ({ key: lot.key, expiresOn: expiry[lot.key] })),
                }
              : {}),
          }),
        },
      ),
    onSuccess: async () => {
      setDecision(null);
      setReason("");
      setExpiry({});
      setNotice(ui("Redemption decision saved."));
      await refresh();
    },
    onError: async (error: Error) => {
      setNotice(error.message);
      const updated = await rows.refetch();
      const row = updated.data?.items?.find((item) => item.id === decision?.row.id);
      if (row && decision) {
        if (row.fulfillmentStatus !== "PENDING") setDecision(null);
        else setDecision({ ...decision, row });
      }
    },
  });
  const today = companyDateString(new Date());
  const config = {
    startsOn,
    endsOn: repeat ? null : endsOn,
    repeatIntervalMonths: repeat,
    receiptMonth,
    receiptDay: Number(receiptDay),
  };
  const firstPeriod = receiptCyclePeriod(config);
  const periods = firstPeriod ? upcomingReceiptCycles(config, today) : [];
  const dayOptions = Array.from({ length: 31 }, (_, i) => i + 1).filter((day) =>
    Boolean(receiptCyclePeriod({ ...config, receiptDay: day })),
  );
  const validNewSchedule = Boolean(firstPeriod && periods.length && (!repeat || receiptDay));
  const active =
    Boolean(schedules.data?.activeScheduleId) ||
    schedules.data?.items?.some((item) => item.status === "ACTIVE");
  return (
    <section aria-label={ui("Reward receipt schedules")} className="space-y-4">
      <div>
        <h3 className="font-semibold">{ui("Reward receipt schedules")}</h3>
        <p className="text-sm text-muted-foreground">
          {ui(
            "Choose when redemption starts, the cycle and its receipt day. Each cycle has one receipt date. A one-time schedule pays on its end date.",
          )}
        </p>
      </div>
      {notice && (
        <p
          role={create.isError || stop.isError || decide.isError ? "alert" : "status"}
          className="rounded border p-3"
        >
          {notice}
        </p>
      )}
      {canManage && (
        <div className="space-y-3 rounded border p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="receipt-start">{ui("Redemption starts on")}</Label>
              <Input
                id="receipt-start"
                type="date"
                value={startsOn}
                onChange={(event) => setStartsOn(event.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="receipt-repeat">{ui("Repeat receipt schedule")}</Label>
              <select
                id="receipt-repeat"
                className="h-10 w-full rounded-md border bg-background px-3"
                value={repeat}
                onChange={(event) => {
                  const interval = Number(event.target.value);
                  setRepeat(interval);
                  setReceiptMonth(interval === 1 ? 1 : Math.min(receiptMonth, interval || 1));
                }}
              >
                {repeats.map(([value, label]) => (
                  <option key={value} value={value}>
                    {ui(label)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {!repeat ? (
            <div className="space-y-2">
              <Label htmlFor="receipt-end">{ui("Redemption ends on")}</Label>
              <Input
                id="receipt-end"
                type="date"
                min={startsOn || today}
                value={endsOn}
                onChange={(event) => setEndsOn(event.target.value)}
              />
              <p className="text-sm text-muted-foreground">
                {ui("For a one-time schedule, the receipt date is the end date.")}
              </p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {repeat > 1 && (
                <div>
                  <Label htmlFor="receipt-month">{ui("Month within each cycle")}</Label>
                  <select
                    id="receipt-month"
                    className="h-10 w-full rounded-md border bg-background px-3"
                    value={receiptMonth}
                    onChange={(event) => setReceiptMonth(Number(event.target.value))}
                  >
                    {Array.from({ length: repeat }, (_, i) => (
                      <option key={i + 1} value={i + 1}>
                        {monthLabel(i + 1)}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-muted-foreground">
                    {ui("Month 1 is the calendar month containing the start date.")}
                  </p>
                </div>
              )}
              <div>
                <Label htmlFor="receipt-day">{ui("Receipt day of month")}</Label>
                <select
                  id="receipt-day"
                  disabled={!startsOn}
                  className="h-10 w-full rounded-md border bg-background px-3"
                  value={receiptDay}
                  onChange={(event) => setReceiptDay(event.target.value)}
                >
                  <option value="">{ui("Select a day")}</option>
                  {dayOptions.map((day) => (
                    <option key={day} value={day}>
                      {day}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-muted-foreground">
                  {ui(
                    "Short months use their last day. Dates before the cycle starts cannot be selected.",
                  )}
                </p>
              </div>
            </div>
          )}
          {startsOn && repeat > 0 && (
            <p className="text-sm">
              {ui("First cycle")}: {formatCompanyDate(`${startsOn}T00:00:00+07:00`)} –{" "}
              {(() => {
                const fallback = receiptCyclePeriod({
                  ...config,
                  receiptMonth: repeat,
                  receiptDay: 31,
                });
                return fallback ? formatCompanyDate(`${fallback.endsOn}T00:00:00+07:00`) : "—";
              })()}
            </p>
          )}
          {periods.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="mb-2 text-left font-medium">
                  {ui("Upcoming receipt cycles")}
                </caption>
                <thead>
                  <tr>
                    <th className="p-2">{ui("Cycle")}</th>
                    <th className="p-2">{ui("Receipt date")}</th>
                  </tr>
                </thead>
                <tbody>
                  {periods.map((period) => (
                    <tr key={period.startsOn} className="border-t">
                      <td className="p-2">
                        {formatCompanyDate(`${period.startsOn}T00:00:00+07:00`)} –{" "}
                        {formatCompanyDate(`${period.endsOn}T00:00:00+07:00`)}
                      </td>
                      <td className="p-2 font-medium">
                        {formatCompanyDate(`${period.receiptDate}T00:00:00+07:00`)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {startsOn && !validNewSchedule && (
            <p role="status" className="text-sm text-muted-foreground">
              {ui("Choose an end date or a valid receipt month and day within the first cycle.")}
            </p>
          )}
          {active && (
            <p className="text-sm text-muted-foreground">
              {ui("Stop the active schedule before creating another one.")}
            </p>
          )}
          <Button
            disabled={
              create.isPending ||
              schedules.isPending ||
              schedules.isError ||
              !validNewSchedule ||
              Boolean(active)
            }
            disabledReason={ui(
              active
                ? "Stop the active schedule before creating another one."
                : "Choose a valid cycle range and receipt day. Schedule access is required.",
            )}
            onClick={() => create.mutate()}
          >
            {ui("Create receipt schedule")}
          </Button>
        </div>
      )}
      {schedules.isPending ? (
        <p role="status">{ui("Loading…")}</p>
      ) : schedules.isError ? (
        <div role="alert">
          <p>{ui("Could not load receipt schedules.")}</p>
          <Button variant="outline" onClick={() => void schedules.refetch()}>
            {ui("Try again")}
          </Button>
        </div>
      ) : (
        <>
          {(schedules.data?.items ?? []).map((schedule) => (
            <div
              key={schedule.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded border p-3"
            >
              <div className="space-y-1">
                <p>
                  {ui(schedule.startsOn ? "Redemption starts on" : "First reward receipt date")}:{" "}
                  {formatCompanyDate(
                    `${schedule.startsOn ?? schedule.firstReceiptDate}T00:00:00+07:00`,
                  )}{" "}
                  ·{" "}
                  {ui(
                    repeats.find(([value]) => value === schedule.repeatIntervalMonths)?.[1] ??
                      "Does not repeat",
                  )}{" "}
                  <Badge variant="outline">
                    {ui(
                      schedule.status === "STOPPED"
                        ? "Stopped"
                        : schedule.nextDates.length
                          ? "Active"
                          : "Finished",
                    )}
                  </Badge>
                </p>
                {schedule.startsOn && (
                  <p className="text-sm text-muted-foreground">
                    {schedule.repeatIntervalMonths
                      ? `${schedule.repeatIntervalMonths > 1 ? `${monthLabel(schedule.receiptMonth!)} · ` : ""}${ui("Receipt day of month")}: ${schedule.receiptDay}`
                      : `${ui("Redemption ends on")}: ${formatCompanyDate(`${schedule.endsOn}T00:00:00+07:00`)}`}
                  </p>
                )}
                {!schedule.startsOn && (
                  <p className="text-sm text-muted-foreground">
                    {ui(
                      "Existing first-date schedule. Stop it and create a new schedule to set cycle boundaries.",
                    )}
                  </p>
                )}
                {schedule.nextDates.length > 0 && (
                  <p className="text-sm text-muted-foreground">
                    {ui("Upcoming receipt dates")}:{" "}
                    {schedule.nextDates
                      .map((day) => formatCompanyDate(`${day}T00:00:00+07:00`))
                      .join(" · ")}
                  </p>
                )}
                {schedule.stopReason && (
                  <p className="text-sm">
                    {ui("Reason")}: {schedule.stopReason}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {schedule.status === "ACTIVE" && canManage && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setStopId(schedule.id);
                      setStopReason("");
                      setNotice("");
                    }}
                  >
                    {ui("Stop schedule")}
                  </Button>
                )}
                {schedule.status === "STOPPED" && canReview && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setReview(schedule);
                      setReviewPage(1);
                      setUnresolved(true);
                      setNotice("");
                    }}
                  >
                    {ui("Review redemptions")} ({schedule.pendingDecisions})
                  </Button>
                )}
              </div>
            </div>
          ))}
          {!schedules.data?.items?.length && (
            <p className="text-sm text-muted-foreground">{ui("No receipt schedules yet.")}</p>
          )}
          <div className="flex items-center justify-between gap-2">
            <Button
              variant="outline"
              disabled={page <= 1 || schedules.isFetching}
              onClick={() => setPage(page - 1)}
            >
              {ui("Previous")}
            </Button>
            <span className="text-sm">
              {ui("Page")} {schedules.data?.page ?? page} / {schedules.data?.totalPages ?? 1}
            </span>
            <Button
              variant="outline"
              disabled={page >= (schedules.data?.totalPages ?? 1) || schedules.isFetching}
              onClick={() => setPage(page + 1)}
            >
              {ui("Next")}
            </Button>
          </div>
        </>
      )}
      <Dialog
        open={Boolean(stopId)}
        onOpenChange={(open) => {
          if (!stop.isPending && !open) setStopId(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{ui("Stop receipt schedule")}</DialogTitle>
            <DialogDescription>
              {ui(
                "Future redemptions will be blocked until a new schedule is created. Existing unused rewards await an Admin decision; used rewards remain unchanged.",
              )}
            </DialogDescription>
          </DialogHeader>
          <Label htmlFor="receipt-stop-reason">{ui("Reason")}</Label>
          <Input
            id="receipt-stop-reason"
            value={stopReason}
            onChange={(event) => setStopReason(event.target.value)}
          />
          {stop.isError && <p role="alert">{stop.error.message}</p>}
          <Button
            disabled={stop.isPending || stopReason.trim().length < 5}
            onClick={() => stop.mutate()}
          >
            {ui("Confirm stop")}
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(review) && !decision}
        onOpenChange={(open) => {
          if (!open) setReview(null);
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-5xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{ui("Stopped schedule redemptions")}</DialogTitle>
            <DialogDescription>
              {ui(
                "Choose Continue reward payment or Cancel and refund for each unused redemption. Refunds never return credits to the bank.",
              )}
            </DialogDescription>
          </DialogHeader>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={unresolved}
              onChange={(event) => {
                setUnresolved(event.target.checked);
                setReviewPage(1);
              }}
            />
            {ui("Only awaiting a decision")}
          </label>
          {rows.isPending ? (
            <p>{ui("Loading…")}</p>
          ) : rows.isError ? (
            <div role="alert">
              <p>{rows.error.message}</p>
              <Button onClick={() => void rows.refetch()}>{ui("Try again")}</Button>
            </div>
          ) : (
            <div className="space-y-3">
              {(rows.data?.items ?? []).map((row) => (
                <div key={row.id} className="space-y-2 rounded border p-3">
                  <div className="flex flex-wrap justify-between gap-2">
                    <div>
                      <p className="font-medium">
                        {row.rewardName} · {row.documentNumber ?? row.id}
                      </p>
                      <p>
                        {[row.member.firstName, row.member.lastName].filter(Boolean).join(" ")} ·{" "}
                        {row.member.email}
                      </p>
                      <p className="text-sm">
                        {row.pointsSpent} {ui("credits")} · {ui("Redeemed at")}:{" "}
                        {formatCompanyDate(row.redeemedAt)} · {ui("Receipt")}:{" "}
                        {row.receiptAt ? formatCompanyDate(row.receiptAt) : "—"}
                      </p>
                    </div>
                    <Badge variant="outline">
                      {ui(
                        row.fulfillmentStatus === "CANCELLED"
                          ? "Cancelled"
                          : row.fulfillmentStatus === "FULFILLED"
                            ? "Used"
                            : row.receiptDecision === "CONTINUE"
                              ? "Continue reward payment"
                              : "Awaiting Admin decision",
                      )}
                    </Badge>
                  </div>
                  {row.fulfillmentStatus === "PENDING" && (
                    <div className="flex flex-wrap gap-2">
                      {canDecide && row.receiptDecision !== "CONTINUE" && (
                        <Button
                          variant="outline"
                          onClick={() => {
                            setDecision({ row, action: "continue" });
                            setReason("");
                            setExpiry({});
                          }}
                        >
                          {ui("Continue reward payment")}
                        </Button>
                      )}
                      {canRefund && (
                        <Button
                          variant="outline"
                          disabled={row.refundLots.length === 0}
                          disabledReason={ui(
                            "Original payment details are unavailable. Contact support before refunding.",
                          )}
                          onClick={() => {
                            setDecision({ row, action: "cancel" });
                            setReason("");
                            setExpiry({});
                          }}
                        >
                          {ui("Cancel and refund")}
                        </Button>
                      )}
                      {!canRefund && (
                        <p className="text-sm text-muted-foreground">
                          {ui(
                            "Refunds require reward management and wallet adjustment permissions.",
                          )}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ))}
              {!rows.data?.items?.length && <p>{ui("No redemptions to review.")}</p>}
            </div>
          )}
          <div className="flex items-center justify-between">
            <Button
              variant="outline"
              disabled={(rows.data?.page ?? reviewPage) <= 1 || rows.isFetching}
              onClick={() => setReviewPage((rows.data?.page ?? reviewPage) - 1)}
            >
              {ui("Previous")}
            </Button>
            <span>
              {ui("Page")} {rows.data?.page ?? reviewPage} / {rows.data?.totalPages ?? 1}
            </span>
            <Button
              variant="outline"
              disabled={
                (rows.data?.page ?? reviewPage) >= (rows.data?.totalPages ?? 1) || rows.isFetching
              }
              onClick={() => setReviewPage((rows.data?.page ?? reviewPage) + 1)}
            >
              {ui("Next")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(decision)}
        onOpenChange={(open) => {
          if (!open && !decide.isPending) setDecision(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {ui(decision?.action === "cancel" ? "Cancel and refund" : "Continue reward payment")}
            </DialogTitle>
            <DialogDescription>
              {ui(
                decision?.action === "cancel"
                  ? "Review the exact wallet refunds. Unexpired P-credit keeps its original expiry; expired P-credit requires a new expiry date. R-credit does not expire."
                  : "The reward keeps its originally promised receipt date. This records the Admin decision; it does not transfer money or deliver a gift.",
              )}
            </DialogDescription>
          </DialogHeader>
          {decision?.action === "cancel" &&
            decision.row.refundLots.map((lot) => (
              <div className="rounded border p-3" key={lot.key}>
                <p>
                  {lot.amount} {lot.code}-credit
                </p>
                {lot.needsNewExpiry && (
                  <p className="text-sm text-muted-foreground">
                    {ui("Original expiry")}:{" "}
                    {lot.originalExpiresAt
                      ? formatCompanyDate(lot.originalExpiresAt)
                      : ui("Unknown")}
                  </p>
                )}
                {lot.needsNewExpiry ? (
                  <>
                    <Label htmlFor={`refund-${lot.key}`}>
                      {ui("New expiry for expired P-credit")}
                    </Label>
                    <Input
                      id={`refund-${lot.key}`}
                      type="date"
                      min={today}
                      value={expiry[lot.key] ?? ""}
                      onChange={(event) =>
                        setExpiry((current) => ({ ...current, [lot.key]: event.target.value }))
                      }
                    />
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {ui("Expiry")}:{" "}
                    {lot.originalExpiresAt ? formatCompanyDate(lot.originalExpiresAt) : ui("Never")}
                  </p>
                )}
              </div>
            ))}
          <Label htmlFor="receipt-decision-reason">{ui("Reason")}</Label>
          <Input
            id="receipt-decision-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          {decide.isError && <p role="alert">{decide.error.message}</p>}
          <Button
            disabled={
              decide.isPending ||
              reason.trim().length < 5 ||
              Boolean(
                decision?.action === "cancel" &&
                decision.row.refundLots.some(
                  (lot) => lot.needsNewExpiry && (!expiry[lot.key] || expiry[lot.key]! < today),
                ),
              )
            }
            onClick={() => decide.mutate()}
          >
            {ui("Confirm decision")}
          </Button>
        </DialogContent>
      </Dialog>
    </section>
  );
}
