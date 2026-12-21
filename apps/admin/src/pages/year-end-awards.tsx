import { PageTabs, PageTab } from "@/components/ui/page-tabs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fetchApi } from "@/lib/api-client";
import { useAdminCapability } from "@/lib/admin-permissions";
import { ui } from "@/lib/ui-text";
interface AwardRecipient {
  id: string;
  unlockedAt: string;
  member: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    email: string | null;
    department: string | null;
    status: string;
  };
}
function AwardRecipients({ awardId }: { awardId: string }) {
  const [page, setPage] = useState(1),
    [search, setSearch] = useState("");
  const recipients = useQuery({
    queryKey: ["award-recipients", awardId, page, search],
    queryFn: () =>
      fetchApi<{ items: AwardRecipient[]; total: number; totalPages: number }>(
        `/admin/year-end-awards/${awardId}/recipients?page=${page}&pageSize=10&search=${encodeURIComponent(search)}`,
      ),
  });
  return (
    <section className="min-w-0 space-y-3 border-t pt-3" aria-label={ui("Assigned employees")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">
          {ui("Assigned employees")} ({recipients.data?.total ?? 0})
        </h3>
        <label className="text-xs [&::after]:left-0 [&::after]:max-w-full [&::after]:translate-x-0">
          {ui("Search name or email")}
          <Input
            maxLength={120}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </label>
      </div>
      {recipients.isLoading ? (
        <p role="status">{ui("Loading recipients…")}</p>
      ) : recipients.isError ? (
        <p role="alert">
          {ui("Could not load award recipients.")}{" "}
          <Button variant="link" onClick={() => void recipients.refetch()}>
            {ui("Try again")}
          </Button>
        </p>
      ) : (
        <>
          <div className="overflow-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b">
                  <th className="p-2">{ui("Employee")}</th>
                  <th className="p-2">Email</th>
                  <th className="p-2">{ui("Assigned at")}</th>
                </tr>
              </thead>
              <tbody>
                {recipients.data?.items.map((entry) => (
                  <tr key={entry.id} className="border-b">
                    <td className="p-2">
                      {[entry.member.firstName, entry.member.lastName].filter(Boolean).join(" ") ||
                        "—"}
                      {entry.member.department && (
                        <p className="text-xs text-muted-foreground">{entry.member.department}</p>
                      )}
                    </td>
                    <td className="p-2">{entry.member.email ?? "—"}</td>
                    <td className="whitespace-nowrap p-2">
                      {new Date(entry.unlockedAt).toLocaleString(undefined, {
                        timeZone: "Asia/Ho_Chi_Minh",
                      })}{" "}
                      · UTC+7
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!recipients.data?.items.length && (
            <p className="text-sm text-muted-foreground">
              {ui("No employees have been assigned this award yet.")}
            </p>
          )}
          {(recipients.data?.totalPages ?? 0) > 1 && (
            <div className="flex items-center justify-between">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((value) => value - 1)}
              >
                {ui("Previous")}
              </Button>
              <span className="text-xs">
                {page} / {recipients.data?.totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= (recipients.data?.totalPages ?? 1)}
                onClick={() => setPage((value) => value + 1)}
              >
                {ui("Next")}
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
interface Employee {
  id: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
}
interface Audience {
  scope: "ALL" | "SELECTED";
  selected: Record<string, string>;
}
interface Award {
  id: string;
  name: string;
  conditions: {
    yearEndAward: {
      year: number;
      metric: string;
      minimum: number | null;
      recipientScope?: "ALL" | "SELECTED";
      memberIds?: string[];
    };
  };
  selectedMembers?: Employee[];
  _count: { memberBadges: number };
}
const AWARD_METRIC_LABELS: Record<string, string> = {
  GIVEN: "Credits given during the year",
  RECEIVED: "Credits received from colleagues during the year",
  BALANCE: "Balance at year end",
  MANUAL: "No credit criteria",
};
const employeeLabel = (member: Employee) =>
  [[member.firstName, member.lastName].filter(Boolean).join(" "), member.email]
    .filter(Boolean)
    .join(" · ") || "—";

function RecipientPicker({
  idPrefix,
  value,
  onChange,
  disabled = false,
}: {
  idPrefix: string;
  value: Audience;
  onChange: (value: Audience) => void;
  disabled?: boolean;
}) {
  const [search, setSearch] = useState("");
  const members = useQuery({
    queryKey: ["award-member-search", search.trim()],
    queryFn: () =>
      fetchApi<{ items: Employee[] }>(
        `/admin/year-end-awards/member-search?search=${encodeURIComponent(search.trim())}`,
      ),
    enabled: !disabled && value.scope === "SELECTED" && search.trim().length >= 2,
  });
  const count = Object.keys(value.selected).length;
  return (
    <fieldset className="space-y-3 rounded-md border p-3" disabled={disabled}>
      <div>
        <Label htmlFor={`${idPrefix}-scope`}>{ui("Recipients")}</Label>
        <select
          id={`${idPrefix}-scope`}
          className="h-10 w-full rounded-md border bg-background px-3 text-sm"
          value={value.scope}
          onChange={(event) =>
            onChange({ ...value, scope: event.target.value as Audience["scope"] })
          }
        >
          <option value="ALL">{ui("All active employees")}</option>
          <option value="SELECTED">{ui("Specific employees")}</option>
        </select>
      </div>
      {value.scope === "ALL" ? (
        <p className="text-xs text-muted-foreground">
          {ui(
            "Uses all active employees when Assign is clicked. Credit criteria still apply if configured.",
          )}
        </p>
      ) : (
        <>
          <Label htmlFor={`${idPrefix}-search`}>{ui("Search name or email")}</Label>
          <Input
            id={`${idPrefix}-search`}
            maxLength={120}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            {ui("Enter at least 2 characters to search.")} · {ui("Selected")}: {count} / 500
          </p>
          {members.isFetching && (
            <p role="status" className="text-sm">
              {ui("Searching…")}
            </p>
          )}
          {members.isError && search.trim().length >= 2 && (
            <p role="alert" className="text-sm text-destructive">
              {ui("Employee search could not be loaded.")}{" "}
              <Button type="button" variant="link" onClick={() => void members.refetch()}>
                {ui("Try again")}
              </Button>
            </p>
          )}
          {search.trim().length >= 2 &&
            !members.isFetching &&
            !members.isError &&
            members.data?.items.length === 0 && (
              <p className="text-sm text-muted-foreground">
                {ui("No employees match this search.")}
              </p>
            )}
          {search.trim().length >= 2 && (
            <div className="max-h-48 overflow-auto">
              {members.data?.items
                .filter((member) => !value.selected[member.id])
                .map((member) => (
                  <Button
                    key={member.id}
                    type="button"
                    variant="ghost"
                    disabled={count >= 500 || disabled}
                    className="h-auto w-full justify-start whitespace-normal text-left"
                    onClick={() =>
                      onChange({
                        ...value,
                        selected: { ...value.selected, [member.id]: employeeLabel(member) },
                      })
                    }
                  >
                    {employeeLabel(member)}
                  </Button>
                ))}
            </div>
          )}
          {count >= 500 && (
            <p className="text-xs text-muted-foreground">
              {ui("Select up to 500 employees, or use All active employees.")}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {Object.entries(value.selected).map(([id, label]) => (
              <Button
                key={id}
                type="button"
                size="sm"
                variant="secondary"
                className="h-auto whitespace-normal py-2 text-left"
                aria-label={`${ui("Remove")}: ${label}`}
                onClick={() =>
                  onChange({
                    ...value,
                    selected: Object.fromEntries(
                      Object.entries(value.selected).filter(([entry]) => entry !== id),
                    ),
                  })
                }
              >
                {label} ×
              </Button>
            ))}
          </div>
        </>
      )}
    </fieldset>
  );
}

function ConfiguredAward({
  award,
  canManage,
  newlyCreated,
  onDeleted,
  recipientsOpen: open,
  onRecipientsOpenChange: setOpen,
}: {
  award: Award;
  canManage: boolean;
  newlyCreated: boolean;
  onDeleted: (id: string) => void;
  recipientsOpen: boolean;
  onRecipientsOpenChange: (open: boolean) => void;
}) {
  const client = useQueryClient();
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const remove = useMutation({
    mutationFn: () =>
      fetchApi(`/admin/year-end-awards/${encodeURIComponent(award.id)}`, { method: "DELETE" }),
    onSuccess: async () => {
      setDeleteOpen(false);
      onDeleted(award.id);
      client.setQueryData<Award[]>(["year-end-awards"], (current) =>
        current?.filter((item) => item.id !== award.id),
      );
      client.removeQueries({ queryKey: ["award-recipients", award.id] });
      await Promise.all([
        client.invalidateQueries({ queryKey: ["year-end-awards"] }),
        client.invalidateQueries({ queryKey: ["badges"] }),
      ]);
    },
    onError: (error: Error) => {
      setFailed(true);
      setNotice(error.message);
    },
  });
  const [legacyAudience, setLegacyAudience] = useState<Audience>({
    scope: "SELECTED",
    selected: {},
  });
  const card = useRef<HTMLDivElement>(null);
  const rule = award.conditions.yearEndAward;
  const legacyManual = rule.metric === "MANUAL" && !rule.recipientScope;
  useEffect(() => {
    if (newlyCreated) {
      card.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
      card.current?.focus({ preventScroll: true });
    }
  }, [newlyCreated]);
  const assign = useMutation({
    mutationFn: () =>
      fetchApi<{ qualified: number; newlyAssigned: number }>(
        `/admin/year-end-awards/${award.id}/assign`,
        {
          method: "POST",
          body: JSON.stringify(
            legacyManual
              ? {
                  recipientScope: legacyAudience.scope,
                  ...(legacyAudience.scope === "SELECTED"
                    ? { memberIds: Object.keys(legacyAudience.selected) }
                    : {}),
                }
              : {},
          ),
        },
      ),
    onSuccess: async (result) => {
      setOpen(true);
      setFailed(false);
      setNotice(
        `${ui("Qualifying employees")}: ${result.qualified} · ${ui("New awards")}: ${result.newlyAssigned}`,
      );
      await Promise.all([
        client.invalidateQueries({ queryKey: ["award-recipients", award.id] }),
        client.invalidateQueries({ queryKey: ["year-end-awards"] }),
      ]);
    },
    onError: (error: Error) => {
      setFailed(true);
      setNotice(error.message);
    },
  });
  const missingRecipients =
    legacyManual &&
    legacyAudience.scope === "SELECTED" &&
    Object.keys(legacyAudience.selected).length === 0;
  return (
    <Card ref={card} tabIndex={-1} className="scroll-mt-4" aria-label={award.name}>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <CardTitle className="min-w-0 break-words">{award.name}</CardTitle>
        {canManage && (
          <AlertDialog
            open={deleteOpen}
            onOpenChange={(value) => {
              if (!remove.isPending) setDeleteOpen(value);
            }}
          >
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="text-destructive"
                disabled={assign.isPending || remove.isPending}
                aria-label={`${ui("Delete award")}: ${award.name}`}
                onClick={() => {
                  setNotice("");
                  setFailed(false);
                }}
              >
                <Trash2 className="h-4 w-4" />
                {ui("Delete award")}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{ui("Delete yearly award?")}</AlertDialogTitle>
                <AlertDialogDescription>
                  <span className="block break-words font-medium text-foreground">
                    {award.name}
                  </span>
                  <span className="mt-2 block">
                    {ui(
                      "This removes the award from configuration and revokes all badges already granted for this award. Other awards and credit balances are kept.",
                    )}
                  </span>
                  <span className="mt-2 block">
                    {ui("Awards assigned")}: {award._count.memberBadges}
                  </span>
                </AlertDialogDescription>
              </AlertDialogHeader>
              {failed && notice && (
                <p role="alert" className="text-sm text-destructive">
                  {notice}
                </p>
              )}
              <AlertDialogFooter>
                <AlertDialogCancel disabled={remove.isPending}>{ui("Cancel")}</AlertDialogCancel>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate()}
                >
                  {ui(remove.isPending ? "Deleting…" : "Delete and revoke badges")}
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {newlyCreated && (
          <p role="status" className="text-sm text-muted-foreground">
            {ui("Configuration saved. Use Assign below when you are ready to award employees.")}
          </p>
        )}
        <p>
          {rule.year} · {ui(AWARD_METRIC_LABELS[rule.metric] ?? rule.metric)}{" "}
          {rule.minimum != null ? `${ui("Minimum credits")}: ${rule.minimum}` : ""} ·{" "}
          {ui("Awards assigned")}: {award._count.memberBadges}
        </p>
        {!legacyManual && (
          <div className="text-sm">
            <p className="font-medium">
              {ui("Recipients")}:{" "}
              {ui(
                rule.recipientScope === "SELECTED" ? "Specific employees" : "All active employees",
              )}
              {rule.recipientScope === "SELECTED" ? ` (${rule.memberIds?.length ?? 0})` : ""}
            </p>
            {rule.recipientScope === "SELECTED" && (
              <ul className="mt-1 max-h-40 list-inside list-disc overflow-auto text-muted-foreground">
                {award.selectedMembers?.map((member) => (
                  <li key={member.id}>{employeeLabel(member)}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        {canManage && legacyManual && (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              {ui(
                "This older award has no saved recipients. Choose recipients here before assigning it.",
              )}
            </p>
            <RecipientPicker
              idPrefix={`award-${award.id}`}
              value={legacyAudience}
              onChange={setLegacyAudience}
              disabled={assign.isPending || remove.isPending}
            />
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {canManage && (
            <Button
              disabled={assign.isPending || remove.isPending || missingRecipients}
              disabledReason={ui(
                remove.isPending
                  ? "Deleting…"
                  : assign.isPending
                    ? "Assigning…"
                    : "Select at least one employee or choose All active employees.",
              )}
              onClick={() => assign.mutate()}
            >
              {ui(
                assign.isPending
                  ? "Assigning…"
                  : rule.metric === "MANUAL"
                    ? "Assign award"
                    : "Evaluate year and assign qualifying awards",
              )}
            </Button>
          )}
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button variant="outline">{ui("View recipients")}</Button>
            </DialogTrigger>
            <DialogContent className="max-h-[85dvh] max-w-5xl overflow-y-auto">
              <DialogHeader className="pr-8">
                <DialogTitle className="break-words">{award.name}</DialogTitle>
                <DialogDescription>{ui("Assigned employees")}</DialogDescription>
              </DialogHeader>
              {notice && !failed && (
                <p role="status" className="text-sm">
                  {notice}
                </p>
              )}
              {open && <AwardRecipients awardId={award.id} />}
            </DialogContent>
          </Dialog>
        </div>
        {notice && !deleteOpen && !open && (
          <p
            role={failed ? "alert" : "status"}
            className={failed ? "text-sm text-destructive" : "text-sm"}
          >
            {notice}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export function YearEndAwardsPage() {
  const client = useQueryClient(),
    canManage = useAdminCapability("badge.manage");
  const awards = useQuery({
    queryKey: ["year-end-awards"],
    queryFn: () => fetchApi<Award[]>("/admin/year-end-awards"),
  });
  const [recipientAwardId, setRecipientAwardId] = useState<string | null>(null);
  const [name, setName] = useState(""),
    [year, setYear] = useState(
      new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric" }),
    ),
    [metric, setMetric] = useState("GIVEN"),
    [minimum, setMinimum] = useState("");
  const [audience, setAudience] = useState<Audience>({ scope: "ALL", selected: {} });
  const [awardTab, setAwardTab] = useState("awards");
  const [notice, setNotice] = useState(""),
    [noticeIsError, setNoticeIsError] = useState(false),
    [createdId, setCreatedId] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () =>
      fetchApi<Award>("/admin/year-end-awards", {
        method: "POST",
        body: JSON.stringify({
          name,
          year: Number(year),
          metric,
          ...(metric !== "MANUAL" ? { minimum: Number(minimum) } : {}),
          recipientScope: audience.scope,
          ...(audience.scope === "SELECTED" ? { memberIds: Object.keys(audience.selected) } : {}),
        }),
      }),
    onSuccess: async (award) => {
      setName("");
      setAudience({ scope: "ALL", selected: {} });
      setNoticeIsError(false);
      setNotice("");
      setCreatedId(award.id);
      setAwardTab("awards");
      await client.invalidateQueries({ queryKey: ["year-end-awards"] });
    },
    onError: (error: Error) => {
      setNoticeIsError(true);
      setNotice(error.message);
    },
  });
  const createReason = create.isPending
    ? "Creating…"
    : !name.trim()
      ? "Enter an award title."
      : !/^\d{4}$/.test(year) || Number(year) < 2000 || Number(year) > 2100
        ? "Enter a year from 2000 to 2100."
        : metric !== "MANUAL" && (!/^\d+$/.test(minimum) || !Number.isSafeInteger(Number(minimum)))
          ? "Enter a whole-number award threshold of zero or more."
          : audience.scope === "SELECTED" && !Object.keys(audience.selected).length
            ? "Select at least one employee or choose All active employees."
            : undefined;
  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-bold">{ui("Year-end appreciation awards")}</h1>
      <p className="text-muted-foreground">
        {ui(
          "Choose the award criteria and recipients together. Creating saves the configuration; use Assign on the saved award to grant badges.",
        )}
      </p>
      {notice && (
        <p role={noticeIsError ? "alert" : "status"} className="rounded-md border p-3">
          {notice}
        </p>
      )}
      <PageTabs label="Yearly award sections" value={awardTab} onValueChange={setAwardTab} tabs={[{value:"create",label:"Create award",show:canManage},{value:"awards",label:"Award list"}]}>
      <PageTab value="create">
      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle>{ui("Create yearly award")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-3 md:grid-cols-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (!createReason) create.mutate();
              }}
            >
              <div>
                <Label htmlFor="award-name">{ui("Award title")}</Label>
                <Input
                  id="award-name"
                  maxLength={120}
                  disabled={create.isPending}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="award-year">{ui("Year")}</Label>
                <Input
                  id="award-year"
                  type="number"
                  min="2000"
                  max="2100"
                  disabled={create.isPending}
                  value={year}
                  onChange={(event) => setYear(event.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="award-metric">{ui("Award criteria")}</Label>
                <select
                  id="award-metric"
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  value={metric}
                  disabled={create.isPending}
                  onChange={(event) => setMetric(event.target.value)}
                >
                  {Object.entries(AWARD_METRIC_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {ui(label)}
                    </option>
                  ))}
                </select>
              </div>
              {metric !== "MANUAL" && (
                <div>
                  <Label htmlFor="award-minimum">{ui("Minimum credits")}</Label>
                  <Input
                    id="award-minimum"
                    inputMode="numeric"
                    disabled={create.isPending}
                    value={minimum}
                    onChange={(event) => setMinimum(event.target.value)}
                  />
                </div>
              )}
              <div className="md:col-span-2">
                <RecipientPicker
                  idPrefix="create-award"
                  value={audience}
                  onChange={setAudience}
                  disabled={create.isPending}
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <p className="text-xs text-muted-foreground">
                  {ui(
                    "Create saves only. Employees receive the award after you click Assign on the saved award below.",
                  )}
                </p>
                <Button
                  type="submit"
                  disabled={!!createReason}
                  disabledReason={createReason ? ui(createReason) : undefined}
                >
                  {ui(create.isPending ? "Creating…" : "Create award")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
      </PageTab>
      <PageTab value="awards">
      <h2 className="text-xl font-semibold">{ui("Configured yearly awards")}</h2>
      {awards.isLoading && (
        <p role="status" className="text-sm text-muted-foreground">
          {ui("Loading awards…")}
        </p>
      )}
      {awards.isError && (
        <p role="alert" className="text-sm text-destructive">
          {ui("Awards could not be loaded.")}{" "}
          <Button type="button" variant="link" onClick={() => void awards.refetch()}>
            {ui("Try again")}
          </Button>
        </p>
      )}
      {!awards.isLoading && !awards.isError && awards.data?.length === 0 && (
        <p className="rounded-md border p-4 text-sm text-muted-foreground">
          {ui(
            canManage
              ? "No yearly awards yet. Create a title and criteria above to get started."
              : "No yearly awards have been configured yet.",
          )}
        </p>
      )}
      {awards.data?.map((award) => (
        <ConfiguredAward
          key={award.id}
          award={award}
          canManage={canManage}
          newlyCreated={createdId === award.id}
          recipientsOpen={recipientAwardId === award.id}
          onRecipientsOpenChange={(open) =>
            setRecipientAwardId((current) =>
              open ? award.id : current === award.id ? null : current,
            )
          }
          onDeleted={(id) => {
            setRecipientAwardId((current) => (current === id ? null : current));
            setCreatedId((current) => (current === id ? null : current));
            setNoticeIsError(false);
            setNotice(ui("Yearly award deleted and granted badges revoked."));
          }}
        />
      ))}
      </PageTab>
      </PageTabs>
    </div>
  );
}
