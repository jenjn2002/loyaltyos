import { useAdminCapability } from "@/lib/admin-permissions";
import { ui } from "@/lib/ui-text";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, TrendingUp, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { fetchApi } from "@/lib/api-client";
import { companyDateTimeToIso, formatCompanyDate, formatCompanyDateTime } from "@/lib/company-time";

interface Redemption {
  id: string;
  memberId: string;
  reward?: { id: string; name: string };
  pointsSpent: number;
  documentNumber?: string | null;
  cashValueMinor?: number | null;
  currency?: string | null;
  receiptAt?: string | null;
  receiptDecision?: string | null;
  receiptSchedule?: {status:string}|null;
  payments?: { amount: number; pointType: { code: string; unitLabel: string } }[];
  redeemedAt: string;
  fulfillmentStatus: "PENDING" | "FULFILLED" | "CANCELLED";
  member?: { email: string | null; firstName: string | null; lastName: string | null };
  pointType: { id: string; code: string; name: string; unitLabel: string } | null;
}

interface RedemptionsResponse {
  items: Redemption[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface RedemptionsMetrics {
  totalRedemptions: number;
  uniqueMembers: number;
  totalPointsSpent: number;
}

export function RewardsRedemptionsPage({ allRewards = false }: { allRewards?: boolean } = {}): JSX.Element {
  const canViewPolicy=useAdminCapability("point_type.view");
  const { id } = useParams<{ id: string }>();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [status, setStatus] = useState<"" | Redemption["fulfillmentStatus"]>("");

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [rewardSearch, setRewardSearch] = useState("");
  const invalidDates = Boolean(from && to && from > to);
  const rewardId = allRewards ? "" : id ?? "";
  const { data: redemptions, isLoading, isError } = useQuery<RedemptionsResponse>({
    queryKey: ["reward-redemptions", rewardId, page, pageSize, status, from, to, rewardSearch],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (status) params.set("status", status);
      if (from) params.set("from", companyDateTimeToIso(from));
      if (to) params.set("to", companyDateTimeToIso(to));
      if (allRewards && rewardSearch.trim()) params.set("reward", rewardSearch.trim());
      return fetchApi<RedemptionsResponse>(
        `${rewardId ? `/admin/rewards/${rewardId}/redemptions` : "/admin/rewards/redemptions"}?${params.toString()}`,
      );
    },
    enabled: (allRewards || Boolean(rewardId)) && !invalidDates,
  });

  const { data: reward } = useQuery<{ name: string }>({
    queryKey: ["reward", id],
    queryFn: async () => fetchApi<{ name: string }>(`/admin/rewards/${rewardId}`),
    enabled: Boolean(rewardId),
  });

  const items = redemptions?.items ?? [];

  const metrics: RedemptionsMetrics = {
    totalRedemptions: redemptions?.total ?? 0,
    uniqueMembers: new Set(items.map((r) => r.memberId)).size,
    totalPointsSpent: items.reduce((sum, r) => sum + r.pointsSpent, 0),
  };
  const totalPages = Math.max(
    1,
    redemptions?.totalPages ?? Math.ceil(metrics.totalRedemptions / pageSize),
  );
  useEffect(() => { if (redemptions && page > totalPages) setPage(totalPages); }, [page, totalPages, redemptions]);
  const firstVisible = metrics.totalRedemptions === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastVisible = Math.min(page * pageSize, metrics.totalRedemptions);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/rewards">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold">
            {reward ? `Redemptions: ${reward.name}` : ui("Redemptions")}
          </h1>
          <p className="text-sm text-muted-foreground">{ui("Redemption history and metrics")}</p>
        </div>
      </div>

      {canViewPolicy&&<Button variant="outline" asChild><Link to="/credit-policy#reward-policy">{ui("Manage receipt schedules")}</Link></Button>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{ui("Matching Redemptions")}</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics.totalRedemptions}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{ui("Unique Members on this page")}</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics.uniqueMembers}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{ui("Point units spent on this page")}</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {metrics.totalPointsSpent.toLocaleString()} pts
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <CardTitle>{ui("Redemption History")}</CardTitle>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {allRewards && <div className="space-y-1"><label htmlFor="redemption-reward" className="text-sm font-medium">{ui("Reward name or ID")}</label><Input id="redemption-reward" value={rewardSearch} onChange={(event) => { setRewardSearch(event.target.value); setPage(1); }} /></div>}
            <div className="space-y-1"><label htmlFor="redemption-from" className="text-sm font-medium">{ui("Redeemed from")}</label><Input id="redemption-from" type="datetime-local" step="1" value={from} onChange={(event) => { setFrom(event.target.value); setPage(1); }} /></div>
            <div className="space-y-1"><label htmlFor="redemption-to" className="text-sm font-medium">{ui("Redeemed until")}</label><Input id="redemption-to" type="datetime-local" step="1" value={to} onChange={(event) => { setTo(event.target.value); setPage(1); }} /></div>
            <div className="space-y-1">
              <label htmlFor="redemption-status" className="text-sm font-medium">
                {ui("Filter by status")}
              </label>
              <select
                id="redemption-status"
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value as typeof status);
                  setPage(1);
                }}
              >
                <option value="">{ui("All statuses")}</option>
                <option value="PENDING">{ui("Available to use")}</option>
                <option value="FULFILLED">{ui("Used")}</option>
                <option value="CANCELLED">{ui("Cancelled")}</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="redemption-page-size" className="text-sm font-medium">
                {ui("Rows per page")}
              </label>
              <select
                id="redemption-page-size"
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setPage(1);
                }}
              >
                {[20, 50, 100].map((size) => (
                  <option key={size} value={size}>{size}</option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {invalidDates ? <p role="alert" className="text-destructive">{ui("End date must be on or after start date")}</p> : isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={String(i)} className="h-12 w-full" />
              ))}
            </div>
          ) : isError ? (
            <p role="alert" className="py-8 text-center text-destructive">
              {ui("Failed to load redemption history.")}
            </p>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
                <p>
                  {ui("Showing")} {firstVisible}–{lastVisible} {ui("of")} {metrics.totalRedemptions}{" "}
                  {ui("redemptions")}
                </p>
                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                  >
                    {ui("Previous")}
                  </Button>
                  <span>{ui("Page")} {page} / {totalPages}</span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                  >
                    {ui("Next")}
                  </Button>
                </div>
              </div>
              {items.length === 0 ? (
                <p className="py-8 text-center text-muted-foreground">
                  {ui(status ? "No redemptions match this status." : "No redemptions yet")}
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{ui("Date")}</TableHead>
                      {allRewards && <TableHead>{ui("Reward")}</TableHead>}
                      <TableHead>{ui("Member")}</TableHead>
                      <TableHead>{ui("Points Spent")}</TableHead>
                      <TableHead>{ui("Usage")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell>
                          {formatCompanyDateTime(r.redeemedAt)}
                        </TableCell>
                        {allRewards && <TableCell>{r.reward?.name ?? "—"}</TableCell>}
                        <TableCell>
                          <div>
                            <p className="font-medium">
                              {[r.member?.firstName, r.member?.lastName].filter(Boolean).join(" ") ||
                                r.member?.email ||
                                r.memberId}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {r.member?.email ?? r.memberId}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">
                            {r.payments?.length
                              ? r.payments
                                  .map((payment) => `${payment.amount.toLocaleString()} ${payment.pointType.unitLabel}`)
                                  .join(" + ")
                              : `${r.pointsSpent.toLocaleString()} ${r.pointType?.unitLabel ?? "credits"}`}
                          </Badge>
                          {r.documentNumber && <p className="text-xs">{r.documentNumber}</p>}
                          {r.cashValueMinor != null && (
                            <p className="text-xs">
                              {(r.cashValueMinor / 100).toLocaleString()} {r.currency}
                            </p>
                          )}
                          {r.receiptAt && (
                            <p className="text-xs">
                              {ui("Receipt")}: {formatCompanyDate(r.receiptAt)}
                            </p>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Badge
                              variant={
                                r.fulfillmentStatus === "FULFILLED"
                                  ? "default"
                                  : r.fulfillmentStatus === "CANCELLED"
                                    ? "destructive"
                                    : "outline"
                              }
                            >
                              {ui(
                                r.fulfillmentStatus === "FULFILLED"
                                  ? "Used"
                                  : r.fulfillmentStatus === "PENDING"
                                    ? (r.receiptSchedule?.status==="STOPPED" && r.receiptDecision!=="CONTINUE"?"Awaiting Admin decision":"Available to use")
                                    : "Cancelled",
                              )}
                            </Badge>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
