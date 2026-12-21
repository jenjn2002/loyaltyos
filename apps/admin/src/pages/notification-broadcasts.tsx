import { PageTabs, PageTab } from "@/components/ui/page-tabs";
import { ui } from "@/lib/ui-text";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, ChevronLeft, Loader2, Megaphone, Search, Send, Users, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createUuid } from "@/lib/random-uuid";
import { fetchApi } from "@/lib/api-client";
import { useAdminPermissions } from "@/lib/admin-permissions";

type AudienceType = "ALL" | "DEPARTMENT" | "MEMBERS";
interface MemberOption {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  department: string | null;
}
interface DepartmentOption { name: string; count: number }
interface AudienceOptions { activeMemberCount: number; departments: DepartmentOption[]; pushConfigured: boolean }
interface DeliveryCounts { [channel: string]: { [status: string]: number } }
interface Broadcast {
  id: string;
  title: string;
  body: string;
  audience: { type: AudienceType; department?: string; memberIds?: string[] };
  recipientCount: number;
  pushRequested: boolean;
  createdAt: string;
  createdBy?: { name: string; email: string | null } | null;
  deliveryStatus?: DeliveryCounts;
}
interface Page<T> { items: T[]; total: number; page: number; pageSize: number; totalPages: number }
interface Recipient {
  member: MemberOption;
  inApp: { status: string; sentAt: string | null; readAt: string | null };
  push: { status: string; sentAt: string | null; error: string | null } | null;
}
interface BroadcastPayload {
  title: string;
  body: string;
  audience: { type: AudienceType; department?: string; memberIds?: string[] };
  sendPush: boolean;
}
interface SavedBroadcastOperation { key: string; payload: BroadcastPayload; selectedMembers: MemberOption[] }

function displayName(member: MemberOption): string {
  const name = [member.firstName, member.lastName].filter((part): part is string => Boolean(part?.trim())).join(" ");
  return name || member.email || member.id;
}

function audienceLabel(audience: Broadcast["audience"]): string {
  if (audience.type === "ALL") return ui("All active members");
  if (audience.type === "DEPARTMENT") return audience.department ?? ui("Department");
  return ui("Selected members");
}

function statusLabel(status: string): string {
  return ui(status.toLowerCase().replaceAll("_", " ").replace(/^\w/, (letter) => letter.toUpperCase()));
}

function formatDate(date: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(date));
}

export function NotificationBroadcastsPage(): JSX.Element {
  const [broadcastTab, setBroadcastTab] = useState("compose");
  const permissions = useAdminPermissions();
  const canManage = permissions.can("notification.manage");
  const queryClient = useQueryClient();
  const profileQuery = useQuery({
    queryKey: ["notification-broadcasts", "admin-profile"],
    queryFn: () => fetchApi<{ id: string; programId: string }>("/admin/me"),
    refetchOnMount: "always",
  });
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audienceType, setAudienceType] = useState<AudienceType>("ALL");
  const [department, setDepartment] = useState("");
  const [selectedMembers, setSelectedMembers] = useState<MemberOption[]>([]);
  const [memberSearch, setMemberSearch] = useState("");
  const [sendPush, setSendPush] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [requestKey, setRequestKey] = useState<string | null>(null);
  const [storageLoadedFor, setStorageLoadedFor] = useState<string | null>(null);
  const [savedOperation, setSavedOperation] = useState<SavedBroadcastOperation | null>(null);
  const [page, setPage] = useState(1);
  const [selectedBroadcastId, setSelectedBroadcastId] = useState<string | null>(null);
  const [recipientPage, setRecipientPage] = useState(1);
  const [recipientSearch, setRecipientSearch] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const profile = profileQuery.isSuccess && !profileQuery.isFetching && !profileQuery.isError ? profileQuery.data : undefined;
  const storageKey = profile?.id && profile.programId
    ? `notification-broadcast:${encodeURIComponent(profile.programId)}:${encodeURIComponent(profile.id)}`
    : null;

  useEffect(() => {
    if (!storageKey) return;
    try {
      const raw = window.localStorage.getItem(storageKey);
      const operation = raw ? JSON.parse(raw) as SavedBroadcastOperation : null;
      const valid = operation && typeof operation.key === "string" && operation.payload &&
        typeof operation.payload.title === "string" && typeof operation.payload.body === "string" &&
        ["ALL", "DEPARTMENT", "MEMBERS"].includes(operation.payload.audience?.type) &&
        Array.isArray(operation.selectedMembers)
        ? operation
        : null;
      setSavedOperation(valid);
      if (valid) {
        setTitle(valid.payload.title);
        setBody(valid.payload.body);
        setAudienceType(valid.payload.audience.type);
        setDepartment(valid.payload.audience.department ?? "");
        setSelectedMembers(valid.selectedMembers);
        setSendPush(valid.payload.sendPush);
        setRequestKey(valid.key);
        setReviewing(true);
        setNotice(ui("A saved broadcast is ready to resume. Retry the same message to check its result safely."));
      }
    } catch {
      setError(ui("Unable to read the saved broadcast recovery details in this browser."));
    }
    setStorageLoadedFor(storageKey);
  }, [storageKey]);

  const optionsQuery = useQuery({
    queryKey: ["notification-broadcasts", "audience-options"],
    queryFn: () => fetchApi<AudienceOptions>("/admin/notification-broadcasts/audience-options"),
  });
  const historyQuery = useQuery({
    queryKey: ["notification-broadcasts", page],
    queryFn: () => fetchApi<Page<Broadcast>>(`/admin/notification-broadcasts?page=${page}&pageSize=20`),
  });
  const memberQuery = useQuery({
    queryKey: ["notification-broadcasts", "member-search", memberSearch],
    queryFn: () => fetchApi<MemberOption[]>(`/admin/notification-broadcasts/member-search?search=${encodeURIComponent(memberSearch.trim())}`),
    enabled: canManage && audienceType === "MEMBERS" && memberSearch.trim().length >= 2,
  });
  const recipientQuery = useQuery({
    queryKey: ["notification-broadcasts", selectedBroadcastId, "recipients", recipientPage, recipientSearch],
    queryFn: () => fetchApi<Page<Recipient> & { broadcast: Broadcast }>(
      `/admin/notification-broadcasts/${encodeURIComponent(selectedBroadcastId ?? "")}/recipients?page=${recipientPage}&pageSize=20&search=${encodeURIComponent(recipientSearch)}`,
    ),
    enabled: Boolean(selectedBroadcastId),
  });

  const createMutation = useMutation({
    mutationFn: async (operation: SavedBroadcastOperation) => {
      return fetchApi<{ broadcast: Broadcast; idempotent: boolean }>("/admin/notification-broadcasts", {
        method: "POST",
        headers: { "Idempotency-Key": operation.key },
        body: JSON.stringify(operation.payload),
      });
    },
    onSuccess: async ({ broadcast }, operation) => {
      let recoveryCleared = !storageKey;
      if (storageKey) {
        try {
          window.localStorage.removeItem(storageKey);
          recoveryCleared = window.localStorage.getItem(storageKey) === null;
        } catch { recoveryCleared = false; }
      }
      if (!recoveryCleared) {
        setRequestKey(operation.key);
        setSavedOperation(operation);
        setReviewing(true);
        setNotice(ui("The broadcast was accepted, but recovery details could not be cleared. Retry this same broadcast before starting another."));
        setError(null);
        await queryClient.invalidateQueries({ queryKey: ["notification-broadcasts"] });
        return;
      }
      setNotice(ui("Broadcast sent to {{count}} members.").replace("{{count}}", String(broadcast.recipientCount)));
      setBroadcastTab("history");
      setTitle(""); setBody(""); setDepartment(""); setSelectedMembers([]); setMemberSearch("");
      setAudienceType("ALL"); setSendPush(false); setReviewing(false); setRequestKey(null); setSavedOperation(null); setError(null);
      await queryClient.invalidateQueries({ queryKey: ["notification-broadcasts"] });
    },
    onError: (reason) => setError(reason instanceof Error ? reason.message : ui("The broadcast could not be sent.")),
  });
  const retryMutation = useMutation({
    mutationFn: (id: string) => fetchApi<{ retried: number }>(`/admin/notification-broadcasts/${encodeURIComponent(id)}/retry-push`, { method: "POST" }),
    onSuccess: async ({ retried }) => {
      setNotice(ui("Retry queued for {{count}} failed push notifications.").replace("{{count}}", String(retried)));
      await queryClient.invalidateQueries({ queryKey: ["notification-broadcasts"] });
      await recipientQuery.refetch();
    },
    onError: (reason) => setError(reason instanceof Error ? reason.message : ui("The retry could not be queued.")),
  });

  const estimate = useMemo(() => {
    if (audienceType === "ALL") return optionsQuery.data?.activeMemberCount ?? 0;
    if (audienceType === "DEPARTMENT") return optionsQuery.data?.departments.find((item) => item.name === department)?.count ?? 0;
    return selectedMembers.length;
  }, [audienceType, department, optionsQuery.data, selectedMembers.length]);
  const selectedBroadcast = historyQuery.data?.items.find((item) => item.id === selectedBroadcastId);
  const operationReady = Boolean(storageKey && storageLoadedFor === storageKey);
  const operationLocked = Boolean(requestKey);

  function invalidateRequestKey(): void {
    setRequestKey(null);
    setError(null);
    setNotice(null);
  }

  function addMember(member: MemberOption): void {
    if (requestKey) return;
    if (selectedMembers.some((item) => item.id === member.id) || selectedMembers.length >= 5000) return;
    setSelectedMembers((current) => [...current, member]);
    invalidateRequestKey();
  }

  function removeMember(id: string): void {
    if (requestKey) return;
    setSelectedMembers((current) => current.filter((member) => member.id !== id));
    invalidateRequestKey();
  }

  function submitBroadcast(): void {
    if (!canManage || createMutation.isPending || !storageKey || !operationReady) return;
    const payload: BroadcastPayload = audienceType === "ALL"
      ? { title, body, audience: { type: "ALL" }, sendPush }
      : audienceType === "DEPARTMENT"
        ? { title, body, audience: { type: "DEPARTMENT", department }, sendPush }
        : { title, body, audience: { type: "MEMBERS", memberIds: selectedMembers.map((member) => member.id) }, sendPush };
    const operation = savedOperation ?? { key: requestKey ?? createUuid(), payload, selectedMembers };
    if (savedOperation && JSON.stringify(savedOperation.payload) !== JSON.stringify(payload)) {
      setError(ui("This saved broadcast is locked to its original message. Retry it or resume from the saved message."));
      return;
    }
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(operation));
    } catch {
      setError(ui("Could not save recovery details in this browser. Nothing was sent. Free browser storage and try again."));
      return;
    }
    setRequestKey(operation.key);
    setSavedOperation(operation);
    setError(null);
    createMutation.mutate(operation);
  }

  const canReview = Boolean(title.trim() && body.trim() && estimate > 0 && (audienceType !== "DEPARTMENT" || department));

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <header className="flex items-start gap-3">
        <div className="rounded-lg bg-primary/10 p-2 text-primary"><Megaphone className="h-6 w-6" /></div>
        <div>
          <h1 className="text-2xl font-semibold">{ui("Notification broadcasts")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{ui("Send an in-app message to active members and review delivery by recipient.")}</p>
        </div>
      </header>

      {notice && <div role="status" className="rounded-md border border-green-600/30 bg-green-50 px-4 py-3 text-sm text-green-900">{notice}</div>}
      {error && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>}

      <PageTabs label="Broadcast sections" value={broadcastTab} onValueChange={setBroadcastTab} tabs={[{value:"compose",label:"Create broadcast",show:canManage},{value:"history",label:"Broadcast history"},{value:"recipients",label:"Recipients",show:Boolean(selectedBroadcastId)}]}>
      <PageTab value="compose">
      {canManage && <Card>
        <CardHeader>
          <CardTitle>{reviewing ? ui("Review broadcast") : ui("Create a broadcast")}</CardTitle>
          <CardDescription>{reviewing ? ui("Check the message and audience before sending.") : ui("Messages are added to each recipient’s in-app inbox.")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {!reviewing ? <>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="broadcast-title">{ui("Title")}</Label>
                <Input id="broadcast-title" maxLength={160} disabled={!operationReady || operationLocked} value={title} onChange={(event) => { setTitle(event.target.value); invalidateRequestKey(); }} placeholder={ui("A short message title")} />
                <p className="text-right text-xs text-muted-foreground">{title.length}/160</p>
              </div>
              <div className="space-y-2">
                <Label>{ui("Audience")}</Label>
                <Select value={audienceType} disabled={!operationReady || operationLocked} onValueChange={(value: AudienceType) => { setAudienceType(value); setReviewing(false); invalidateRequestKey(); }}>
                  <SelectTrigger aria-label={ui("Audience")}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">{ui("All active members")}</SelectItem>
                    <SelectItem value="DEPARTMENT">{ui("One department")}</SelectItem>
                    <SelectItem value="MEMBERS">{ui("Choose members")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="broadcast-body">{ui("Message")}</Label>
              <Textarea id="broadcast-body" maxLength={4000} rows={5} disabled={!operationReady || operationLocked} value={body} onChange={(event) => { setBody(event.target.value); invalidateRequestKey(); }} placeholder={ui("Write the message members will receive")} />
              <p className="text-right text-xs text-muted-foreground">{body.length}/4000</p>
            </div>

            {audienceType === "DEPARTMENT" && <div className="space-y-2">
              <Label>{ui("Department")}</Label>
              <Select value={department} disabled={!operationReady || operationLocked} onValueChange={(value) => { setDepartment(value); invalidateRequestKey(); }}>
                <SelectTrigger aria-label={ui("Department")}><SelectValue placeholder={ui("Select a department")} /></SelectTrigger>
                <SelectContent>{(optionsQuery.data?.departments ?? []).map((item) => <SelectItem key={item.name} value={item.name}>{item.name} · {item.count}</SelectItem>)}</SelectContent>
              </Select>
            </div>}

            {audienceType === "MEMBERS" && <div className="space-y-3">
              <Label htmlFor="member-search">{ui("Find active members")}</Label>
              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input id="member-search" disabled={!operationReady || operationLocked} value={memberSearch} onChange={(event) => setMemberSearch(event.target.value)} className="pl-9" placeholder={ui("Search name, email, department or member ID")} />
              </div>
              {memberQuery.isFetching && <p className="text-sm text-muted-foreground">{ui("Searching…")}</p>}
              {memberQuery.data?.length ? <div className="max-h-48 divide-y overflow-auto rounded-md border">
                {memberQuery.data.filter((member) => !selectedMembers.some((selected) => selected.id === member.id)).map((member) => <button key={member.id} type="button" disabled={operationLocked} onClick={() => addMember(member)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-accent">
                  <span><span className="font-medium">{displayName(member)}</span><span className="ml-2 text-muted-foreground">{member.email ?? member.id}</span></span>
                  <span className="text-xs text-muted-foreground">{member.department}</span>
                </button>)}
              </div> : memberSearch.trim().length >= 2 && !memberQuery.isFetching ? <p className="text-sm text-muted-foreground">{ui("No active members found.")}</p> : null}
              {selectedMembers.length > 0 && <div className="flex flex-wrap gap-2" aria-label={ui("Selected members")}>
                {selectedMembers.map((member) => <Badge key={member.id} variant="secondary" className="gap-1 py-1">{displayName(member)}<button type="button" disabled={operationLocked} aria-label={`${ui("Remove")} ${displayName(member)}`} onClick={() => removeMember(member.id)}><X className="h-3 w-3" /></button></Badge>)}
              </div>}
            </div>}

            <div className="flex flex-wrap items-start justify-between gap-4 rounded-md bg-muted/50 p-4">
              <div className="flex items-start gap-3">
                <Users className="mt-0.5 h-5 w-5 text-muted-foreground" />
                <div><p className="font-medium">{ui("Estimated audience")}</p><p className="text-sm text-muted-foreground">{optionsQuery.isLoading ? ui("Loading member count…") : ui("{{count}} active members").replace("{{count}}", String(estimate))}</p></div>
              </div>
              {optionsQuery.data?.pushConfigured && <label className="flex max-w-sm items-start gap-2 text-sm">
                <Checkbox disabled={!operationReady || operationLocked} checked={sendPush} onCheckedChange={(checked) => { setSendPush(checked === true); invalidateRequestKey(); }} />
                <span><span className="font-medium">{ui("Also send a push notification")}</span><span className="mt-1 block text-xs text-muted-foreground">{ui("Members who opted out will be skipped. Delivery status will be recorded here.")}</span></span>
              </label>}
            </div>
            {sendPush && !optionsQuery.data?.pushConfigured && <p className="text-sm text-destructive">{ui("Push delivery is not configured.")}</p>}
            <div className="flex justify-end">
              <Button onClick={() => { setReviewing(true); setError(null); }} disabled={!operationReady || operationLocked || !canReview || optionsQuery.isLoading || (sendPush && !optionsQuery.data?.pushConfigured)}><Check className="h-4 w-4" />{ui("Review message")}</Button>
            </div>
          </> : <>
            <div className="rounded-lg border p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm text-muted-foreground">{audienceType === "DEPARTMENT" ? department : audienceLabel({ type: audienceType, department, memberIds: selectedMembers.map((item) => item.id) })} · {ui("{{count}} active members").replace("{{count}}", String(estimate))}</p></div>
                {sendPush && <Badge variant="outline">{ui("In-app + push")}</Badge>}
              </div>
              <p className="mt-4 whitespace-pre-wrap text-sm">{body}</p>
            </div>
            <div className="flex flex-wrap justify-between gap-3">
              <Button variant="outline" onClick={() => setReviewing(false)} disabled={createMutation.isPending || operationLocked}><ChevronLeft className="h-4 w-4" />{ui("Back to edit")}</Button>
              <Button onClick={submitBroadcast} disabled={!canManage || !operationReady || createMutation.isPending}>
                {createMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {createMutation.isPending ? ui("Sending…") : ui("Send to {{count}} members").replace("{{count}}", String(estimate))}
              </Button>
            </div>
          </>}
        </CardContent>
      </Card>}

      </PageTab>
      <PageTab value="history">
      <Card>
        <CardHeader>
          <CardTitle>{ui("Broadcast history")}</CardTitle>
          <CardDescription>{ui("Recent broadcasts, audience size and delivery results.")}</CardDescription>
        </CardHeader>
        <CardContent>
          {historyQuery.isLoading ? <p className="text-sm text-muted-foreground">{ui("Loading broadcasts…")}</p> : historyQuery.isError ? <p role="alert" className="text-sm text-destructive">{ui("Could not load broadcast history.")}</p> : historyQuery.data?.items.length ? <div className="space-y-3">
            {historyQuery.data.items.map((item) => {
              const failedPush = item.deliveryStatus?.PUSH?.FAILED ?? 0;
              const sentInApp = (item.deliveryStatus?.IN_APP?.SENT ?? 0) + (item.deliveryStatus?.IN_APP?.READ ?? 0);
              return <div key={item.id} className="flex flex-col gap-3 rounded-md border p-4 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><h3 className="font-medium">{item.title}</h3>{item.pushRequested && <Badge variant="outline">{ui("Push")}</Badge>}</div>
                  <p className="mt-1 truncate text-sm text-muted-foreground">{audienceLabel(item.audience)} · {item.recipientCount} {ui("members")} · {formatDate(item.createdAt)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{ui("In-app: {{count}} delivered").replace("{{count}}", String(sentInApp))}{item.pushRequested ? ` · ${ui("Push: {{sent}} sent, {{failed}} failed").replace("{{sent}}", String(item.deliveryStatus?.PUSH?.SENT ?? 0)).replace("{{failed}}", String(failedPush))}` : ""}</p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {failedPush > 0 && canManage && <Button size="sm" variant="outline" onClick={() => retryMutation.mutate(item.id)} disabled={retryMutation.isPending}>{retryMutation.isPending ? ui("Retrying…") : ui("Retry failed push ({{count}})").replace("{{count}}", String(failedPush))}</Button>}
                  <Button size="sm" variant="outline" onClick={() => { setSelectedBroadcastId(item.id); setBroadcastTab("recipients"); setRecipientPage(1); setRecipientSearch(""); setError(null); }}><Users className="h-4 w-4" />{ui("Recipients")}</Button>
                </div>
              </div>;
            })}
            <div className="flex items-center justify-between pt-2 text-sm">
              <span className="text-muted-foreground">{ui("Page {{page}} of {{pages}}").replace("{{page}}", String(page)).replace("{{pages}}", String(historyQuery.data.totalPages || 1))}</span>
              <div className="flex gap-2"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>{ui("Previous")}</Button><Button size="sm" variant="outline" disabled={page >= historyQuery.data.totalPages} onClick={() => setPage((value) => value + 1)}>{ui("Next")}</Button></div>
            </div>
          </div> : <div className="rounded-md border border-dashed p-8 text-center"><Bell className="mx-auto h-8 w-8 text-muted-foreground" /><p className="mt-2 font-medium">{ui("No broadcasts yet")}</p><p className="mt-1 text-sm text-muted-foreground">{ui("Sent messages and their recipient status will appear here.")}</p></div>}
        </CardContent>
      </Card>

      </PageTab>
      <PageTab value="recipients">
      {selectedBroadcastId && <Card>
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div><CardTitle>{ui("Recipients")}</CardTitle><CardDescription>{selectedBroadcast?.title ?? recipientQuery.data?.broadcast.title} · {ui("{{count}} total").replace("{{count}}", String(recipientQuery.data?.total ?? selectedBroadcast?.recipientCount ?? 0))}</CardDescription></div>
          <Button size="sm" variant="ghost" aria-label={ui("Close recipients")} onClick={() => { setSelectedBroadcastId(null); setBroadcastTab("history"); }}><X className="h-4 w-4" /></Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative max-w-sm"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input className="pl-9" value={recipientSearch} onChange={(event) => { setRecipientSearch(event.target.value); setRecipientPage(1); }} placeholder={ui("Search recipients")} /></div>
          {recipientQuery.isLoading ? <p className="text-sm text-muted-foreground">{ui("Loading recipients…")}</p> : recipientQuery.data?.items.length ? <>
            <div className="divide-y rounded-md border">
              {recipientQuery.data.items.map((recipient) => <div key={recipient.member.id} className="flex flex-col gap-2 p-3 md:flex-row md:items-center md:justify-between">
                <div><p className="font-medium">{displayName(recipient.member)}</p><p className="text-xs text-muted-foreground">{recipient.member.email ?? recipient.member.id}{recipient.member.department ? ` · ${recipient.member.department}` : ""}</p></div>
                <div className="flex flex-wrap gap-2 text-xs"><Badge variant={recipient.inApp.status === "READ" ? "default" : "secondary"}>{ui("In-app: {{status}}").replace("{{status}}", statusLabel(recipient.inApp.status))}</Badge>{recipient.push && <Badge variant={recipient.push.status === "FAILED" ? "destructive" : "outline"}>{ui("Push: {{status}}").replace("{{status}}", statusLabel(recipient.push.status))}</Badge>}</div>
              </div>)}
            </div>
            <div className="flex items-center justify-between text-sm"><span className="text-muted-foreground">{ui("Page {{page}} of {{pages}}").replace("{{page}}", String(recipientPage)).replace("{{pages}}", String(recipientQuery.data.totalPages || 1))}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={recipientPage <= 1} onClick={() => setRecipientPage((value) => value - 1)}>{ui("Previous")}</Button><Button size="sm" variant="outline" disabled={recipientPage >= recipientQuery.data.totalPages} onClick={() => setRecipientPage((value) => value + 1)}>{ui("Next")}</Button></div></div>
          </> : <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">{ui("No matching recipients.")}</p>}
          {recipientQuery.isError && <p role="alert" className="text-sm text-destructive">{ui("Could not load recipient details.")}</p>}
        </CardContent>
      </Card>}
      </PageTab>
      </PageTabs>
    </div>
  );
}
