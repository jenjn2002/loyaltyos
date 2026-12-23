import { companyDateString, companyDayBounds, formatCompanyDateTime } from "@/lib/company-time";
import { copyText } from "@/lib/clipboard";
import { ui } from "@/lib/ui-text";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fetchApi } from "@/lib/api-client";
import { useAdminCapability } from "@/lib/admin-permissions";
import type { Coupon, PaginatedResponse } from "@/types";

const DISCOUNT_LABELS: Record<string, string> = {
  PERCENTAGE: "Percentage",
  FIXED: "Fixed Amount",
  FREE_PRODUCT: "Free Product",
  FREE_SHIPPING: "Free Shipping",
  EXTRA_POINTS: "Extra Points",
  EXPERIENCE: "Experience",
};

export function CouponsListPage({ rewardId, unassigned = false, attachToRewardId, embedded = false, onAttached }: { onAttached?: () => void; rewardId?: string; unassigned?: boolean; attachToRewardId?: string; embedded?: boolean } = {}): JSX.Element {
  const canManage = useAdminCapability("coupon.manage");
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [modeFilter, setModeFilter] = useState<string>("all");
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [editDraft, setEditDraft] = useState({ discountValue: "", maxUses: "", expiresAt: "" });
  const [editError, setEditError] = useState("");
  const pageSize = 20;

  const modeLabels: Record<string, string> = {
    SHARED: "Shared",
    INDIVIDUAL: "Individual",
    LIMITED: "Limited",
  };

  const { data, isLoading, isError } = useQuery({
    queryKey: ["coupons", rewardId ?? null, unassigned, page, modeFilter],
    queryFn: () => {
      const mode = (modeFilter !== "all" ? `&mode=${modeFilter}` : "") + (rewardId ? `&rewardId=${encodeURIComponent(rewardId)}` : unassigned ? "&unassigned=true" : "");
      return fetchApi<PaginatedResponse<Coupon>>(
        `/admin/coupons?page=${String(page)}&pageSize=${String(pageSize)}${mode}`,
      );
    },
  });

  const attach = useMutation({ mutationFn: (couponId: string) => fetchApi(`/admin/rewards/${attachToRewardId}/coupons/attach`, { method: "POST", body: JSON.stringify({ couponIds: [couponId] }) }), onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["coupons"] }); onAttached?.(); } });
  const [statsId, setStatsId] = useState("");
  const stats = useQuery({ queryKey: ["coupon-stats", statsId], queryFn: () => fetchApi<{ usedCount: number; maxUses: number | null; remaining: number | null; isActive: boolean }>(`/admin/coupons/${statsId}/stats`), enabled: Boolean(statsId) });
  const archiveCoupon = useMutation({
    mutationFn: (id: string) => fetchApi(`/admin/coupons/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["coupons"] }),
  });
  const updateCoupon = useMutation({
    mutationFn: async ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      fetchApi(`/admin/coupons/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: async () => {
      setEditing(null);
      await queryClient.invalidateQueries({ queryKey: ["coupons"] });
    },
  });
  const saveEdit = (): void => {
    if (!editing) return;
    setEditError("");
    const body: Record<string, unknown> = {};
    if (editDraft.discountValue !== "") body.discountValue = Number(editDraft.discountValue);
    body.maxUses = editDraft.maxUses === "" ? null : Number(editDraft.maxUses);
    try {
      body.expiresAt = editDraft.expiresAt === "" ? null : companyDayBounds(editDraft.expiresAt, editDraft.expiresAt).to;
      if (body.expiresAt && editing.startsAt && new Date(String(body.expiresAt)) <= new Date(editing.startsAt)) {
        setEditError(ui("Expiry date must be after the start date."));
        return;
      }
    } catch {
      setEditError(ui("Enter a valid Vietnam date/time."));
      return;
    }
    updateCoupon.mutate({ id: editing.id, body });
  };
  const toggleActive = (coupon: Coupon): void => {
    updateCoupon.mutate({ id: coupon.id, body: { isActive: !coupon.isActive } });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">{ui(unassigned ? "Existing unassigned coupon codes" : rewardId ? "Voucher code inventory" : "All Coupons")}</h2>
        {canManage && !embedded && <Button
          onClick={() => {
            navigate("/rewards/coupons/generate");
          }}
        >
          <Plus className="mr-2 h-4 w-4" />
          {t("coupons.generateCoupon")}
        </Button>}
      </div>

      {archiveCoupon.isError && <p role="alert" className="text-destructive">{archiveCoupon.error.message}</p>}
      {attach.isError && <p role="alert" className="text-destructive">{attach.error.message}</p>}
      {statsId && <div className="rounded-md border p-3"><Button variant="ghost" onClick={() => setStatsId("")}>{ui("Close")}</Button>{stats.isLoading ? <p>{ui("Loading…")}</p> : stats.isError ? <p role="alert">{stats.error.message}</p> : stats.data && <p>{ui("Usage")}: {stats.data.usedCount} / {stats.data.maxUses ?? ui("Unlimited")} · {ui("Remaining")}: {stats.data.remaining ?? ui("Unlimited")}</p>}</div>}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>{ui("All Coupons")}</CardTitle>
          <Select value={modeFilter} onValueChange={(value) => { setModeFilter(value); setPage(1); }}>
            <SelectTrigger className="w-36">
              <SelectValue placeholder={ui("Mode")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{ui("All Modes")}</SelectItem>
              <SelectItem value="SHARED">{ui("Shared")}</SelectItem>
              <SelectItem value="INDIVIDUAL">{ui("Individual")}</SelectItem>
              <SelectItem value="LIMITED">{ui("Limited")}</SelectItem>
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : isError || !data ? (
            <p className="text-destructive">{ui("Failed to load coupons.")}</p>
          ) : data.items.length === 0 ? (
            <p className="text-muted-foreground">{t("common.noResults")}</p>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{ui("Code")}</TableHead>
                    <TableHead>{t("campaigns.type")}</TableHead>
                    <TableHead>{ui("Mode")}</TableHead>
                    <TableHead>{ui("Usage")}</TableHead>
                    <TableHead>{t("common.status")}</TableHead>
                    <TableHead>{ui("Expires")}</TableHead>
                    <TableHead>{ui("Created by")}</TableHead>
                    <TableHead className="w-20" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.items.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-mono font-medium">{c.code}<Button variant="ghost" size="sm" aria-label={`${ui("Copy code")} ${c.code}`} onClick={() => void copyText(c.code)}><Copy className="h-3 w-3" /></Button>{c.assignedRedemptionId && <p className="text-xs text-muted-foreground">{ui("Issued to a member")}</p>}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          {DISCOUNT_LABELS[c.discountType] ?? c.discountType}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {modeLabels[c.mode] ?? c.mode}
                      </TableCell>
                      <TableCell className="text-sm">
                        {c.usedCount}
                        {c.maxUses != null ? ` / ${String(c.maxUses)}` : ""}
                      </TableCell>
                      <TableCell>
                        <Badge
                          className={
                            c.isActive
                              ? "bg-green-100 text-green-800"
                              : "bg-slate-100 text-slate-800"
                          }
                        >
                          {c.isActive ? t("common.active") : t("common.inactive")}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {c.expiresAt ? formatCompanyDateTime(c.expiresAt, i18n.language) : "Never"}
                      </TableCell>
                      <TableCell className="text-sm">
                        {c.createdBy ? <><p className="font-medium">{c.createdBy.name}</p><p className="text-xs text-muted-foreground">{c.createdBy.email}</p></> : <span className="text-muted-foreground">{ui("System / legacy")}</span>}
                      </TableCell>
                      <TableCell>
                        <Button variant="ghost" size="sm" onClick={() => setStatsId(c.id)}>{ui("Usage details")}</Button>
                        {canManage && <div className="flex justify-end gap-1">
                          {attachToRewardId && !c.rewardId && c.usedCount === 0 && <Button variant="outline" size="sm" disabled={attach.isPending} onClick={() => attach.mutate(c.id)}>{ui("Add to this voucher")}</Button>}
                          <Button variant="ghost" size="sm" title={ui("Edit coupon")} onClick={() => {
                            setEditing(c);
                            setEditError("");
                            setEditDraft({ discountValue: c.discountValue == null ? "" : String(c.discountValue), maxUses: c.maxUses == null ? "" : String(c.maxUses), expiresAt: c.expiresAt ? companyDateString(new Date(c.expiresAt)) : "" });
                          }}><Pencil className="h-4 w-4" /></Button>
                          <Button variant="outline" size="sm" disabled={updateCoupon.isPending} onClick={() => toggleActive(c)}>{c.isActive ? ui("Deactivate") : ui("Reactivate")}</Button>
                          {c.isActive && <Button variant="ghost" size="sm" className="text-destructive" title={ui("Archive coupon")} disabled={archiveCoupon.isPending} onClick={() => archiveCoupon.mutate(c.id)}><Trash2 className="h-4 w-4" /></Button>}
                        </div>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {data.totalPages > 1 && (
                <div className="mt-4 flex items-center justify-between">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => {
                      setPage((p) => p - 1);
                    }}
                  >
                    {t("common.previous")}
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    Page {page} of {data.totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= data.totalPages}
                    onClick={() => {
                      setPage((p) => p + 1);
                    }}
                  >
                    {t("common.next")}
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
      <Dialog open={canManage && Boolean(editing)} onOpenChange={(open) => { if (!open) setEditing(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{ui("Edit coupon")}</DialogTitle><DialogDescription>{editing?.code}</DialogDescription></DialogHeader>
          <div className="space-y-3">
            <div><Label htmlFor="coupon-edit-value">{ui("Discount value")}</Label><Input id="coupon-edit-value" type="number" min={0} value={editDraft.discountValue} onChange={(event) => setEditDraft((current) => ({ ...current, discountValue: event.target.value }))} /></div>
            <div><Label htmlFor="coupon-edit-max-uses">{ui("Maximum uses")}</Label><Input id="coupon-edit-max-uses" type="number" min={1} value={editDraft.maxUses} onChange={(event) => setEditDraft((current) => ({ ...current, maxUses: event.target.value }))} /></div>
            <div><Label htmlFor="coupon-edit-expires">{ui("Expires")}</Label><Input id="coupon-edit-expires" type="date" value={editDraft.expiresAt} onChange={(event) => setEditDraft((current) => ({ ...current, expiresAt: event.target.value }))} /></div>
            {editError && <p role="alert" className="text-sm text-destructive">{editError}</p>}
            {updateCoupon.isError && <p role="alert" className="text-sm text-destructive">{updateCoupon.error.message}</p>}
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setEditing(null)}>{ui("Cancel")}</Button><Button disabled={updateCoupon.isPending} onClick={saveEdit}>{updateCoupon.isPending ? ui("Saving…") : ui("Save changes")}</Button></div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
