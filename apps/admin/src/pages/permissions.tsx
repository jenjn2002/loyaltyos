import { ui } from "@/lib/ui-text";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, ShieldCheck, Trash2, UserCog } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fetchApi } from "@/lib/api-client";
import { useSystemBranding } from "@/lib/system-branding";

type Role = string;
type ConfigurableRole = string;
interface PermissionData {
  capabilities: string[];
  roles: { role: Role; label: string; permissions: Record<string, boolean> }[];
  assignableRoles: string[];
  manageableRoles?: string[];
  currentRole: string | null;
}
interface AdminAccount {
  id: string;
  email: string;
  name: string;
  role: Role;
  roleLabel: string;
  isActive: boolean;
  ssoPendingApproval?: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  createdBy?: { id: string; name: string; email: string | null } | null;
}
interface AccountDraft {
  role: Role;
  isActive: boolean;
}

const CAPABILITY_COPY: Record<string, { label: string; description: string }> = {
  "dashboard.view": {
    label: "View dashboard",
    description: "See aggregate program metrics and trends.",
  },
  "member.view": {
    label: "View members",
    description: "See member profiles. Wallet balances and transactions additionally require View wallet ledger.",
  },
  "member.manage": {
    label: "Manage members",
    description: "Create, edit, import, reactivate and offboard members.",
  },
  "member.credentials.manage": {
    label: "Manage member sign-in",
    description: "Provision portal passwords and link or unlink Microsoft identities.",
  },
  "wallet.view": {
    label: "View wallet ledger",
    description: "Read member wallet balances and transactions. Recognition categories have a separate permission.",
  },
  "wallet.adjust": {
    label: "Adjust wallets",
    description: "Add, remove, expire or clear member wallet value.",
  },
  "point_type.view": {
    label: "View Program Book",
    description: "Read P/R credit policy, batch expiry, Give limits, receipt timing and credit value.",
  },
  "point_type.manage": {
    label: "Manage Program Book",
    description: "Configure P/R credit limits, batch expiry, receipt timing and company credit value.",
  },
  "bank.view": {
    label: "View banks",
    description: "Read central funding balances and allocation cycles.",
  },
  "bank.manage": {
    label: "Manage banks",
    description: "Fund banks and open or close allocation cycles.",
  },
  "exchange.view": {
    label: "View exchanges",
    description: "Read rates and member exchange requests.",
  },
  "exchange.manage": {
    label: "Manage exchanges",
    description: "Version rates and cancel, reject or refund requests.",
  },
  "exchange.approve": {
    label: "Approve exchange vouchers",
    description:
      "Approve a pending accounting voucher after reviewing its immutable rate snapshot.",
  },
  "exchange.complete": {
    label: "Complete exchange vouchers",
    description:
      "Mark an approved voucher completed and record its accounting or payment reference.",
  },
  "reward.view": {
    label: "View rewards",
    description: "Read rewards, prices, stock and redemption usage history.",
  },
  "reward.manage": {
    label: "Manage rewards",
    description: "Create and update rewards, credit prices, stock and availability.",
  },
  "campaign.view": {
    label: "View engagement",
    description: "Read campaign configuration and campaign activity.",
  },
  "campaign.manage": {
    label: "Manage engagement",
    description: "Create, edit, activate, pause and archive campaigns.",
  },
  "campaign.execute": {
    label: "Run Events",
    description: "Run an Event immediately using its configured recipients, credit award, budget and limits.",
  },
  "project.view": {
    label: "View projects",
    description: "View project plans, accepted members and confidential budget or allocation details for projects you manage.",
  },
  "project.manage": {
    label: "Manage projects",
    description: "Create project plans, request budget approval, invite members, confirm completion, submit point distributions and close projects.",
  },
  "project.finance.view": {
    label: "View confidential project finances",
    description: "View budgets, point distributions and budget history for projects managed by other project managers.",
  },
  "segment.view": {
    label: "View segments",
    description: "Read segment definitions and their matched members.",
  },
  "segment.manage": {
    label: "Manage segments",
    description: "Create, edit and delete static or dynamic member segments.",
  },
  "tier.view": {
    label: "View tiers",
    description: "Read tier levels, qualification rules and member distribution.",
  },
  "tier.manage": {
    label: "Manage tiers",
    description: "Create, edit, reorder and delete tier qualification rules.",
  },
  "badge.view": {
    label: "View badges",
    description: "Read badges, yearly awards and their assigned employee history.",
  },
  "badge.manage": {
    label: "Manage badges",
    description: "Create and manage badges and yearly awards; search employees, assign manually or evaluate yearly criteria.",
  },
  "coupon.view": {
    label: "View coupons",
    description: "Read coupon codes, usage and validity settings.",
  },
  "coupon.manage": {
    label: "Manage coupons",
    description: "Create, generate, edit and deactivate coupon codes.",
  },
  "coalition.view": {
    label: "View coalition integration",
    description: "Inspect coalition integration settings and connection status.",
  },
  "coalition.manage": {
    label: "Manage coalition integration",
    description: "Configure coalition credentials and transfer behavior.",
  },
  "giftcard.view": {
    label: "View gift cards",
    description: "Read gift card catalog and issuance activity.",
  },
  "giftcard.manage": {
    label: "Manage gift cards",
    description: "Create, update and issue gift cards.",
  },
  "event.view": {
    label: "View event definitions",
    description: "Read trigger event definitions used by campaign automation.",
  },
  "event.manage": {
    label: "Manage event definitions",
    description: "Create, edit and deactivate campaign trigger event definitions.",
  },
  "issuance.view": {
    label: "View issuance rules",
    description: "Read legacy point issuance rules and their schedules.",
  },
  "issuance.manage": {
    label: "Manage issuance rules",
    description: "Create, edit and delete legacy point issuance rules.",
  },
  "recognition.view": {
    label: "View recognition categories",
    description: "Read categories used to classify member recognition transactions.",
  },
  "recognition.manage": {
    label: "Manage recognition categories",
    description: "Create, edit and archive member recognition categories.",
  },
  "notification.view": {
    label: "View notifications",
    description: "Read templates, deliveries and webhook configuration.",
  },
  "customization.manage": { label: "Configure custom forms", description: "Define extra fields, custom document types, role access and state transitions without source-code changes." },
  "custom_document.view": { label: "View custom documents", description: "Read custom documents allowed by their form roles; existing-feature permissions still apply." },
  "custom_document.manage": { label: "Manage custom documents", description: "Create and edit allowed custom documents and request configured state transitions." },
  "notification.manage": {
    label: "Manage notifications",
    description: "Manage templates, member broadcasts, delivery settings and webhooks.",
  },
  "audit.view": {
    label: "View audit log",
    description: "Inspect security and business-operation audit records.",
  },
  "permission.manage": {
    label: "Manage permissions",
    description: "Manage company roles, approve SSO, and create or change all non-Owner administrator accounts, including roles, status and local passwords.",
  },
  "workflow.view": {
    label: "View workflows",
    description: "Review configured approval layers and their assignees.",
  },
  "workflow.manage": {
    label: "Manage workflows",
    description: "Create, edit, activate and remove program approval workflows.",
  },
  "approval.inbox": {
    label: "View approval inbox",
    description: "See pending requests assigned to the current administrator.",
  },
  "approval.view": {
    label: "View approval history",
    description: "Inspect approval request progress, snapshots and decisions.",
  },
  "approval.decide": {
    label: "Decide approvals",
    description: "Approve or reject the active layer of an assigned request.",
  },
  "settings.view": {
    label: "View settings",
    description: "View program integration settings and masked configuration status.",
  },
  "settings.manage": {
    label: "Manage settings",
    description: "Configure company settings, branding and Microsoft 365 sign-in.",
  },
  "api_key.view": {
    label: "View API keys",
    description: "View integration key metadata without revealing secrets.",
  },
  "api_key.manage": {
    label: "Manage API keys",
    description: "Create and revoke integration keys. SERVER keys have full program access.",
  },
  "documentation.view": {
    label: "View documentation",
    description: "Read customer and administrator help articles.",
  },
  "documentation.manage": {
    label: "Manage documentation",
    description: "Create, edit, publish, upload illustrations, and delete help articles.",
  },
};

const CAPABILITY_GROUPS: { id: string; label: string; capabilities: string[] }[] = [
  { id: "dashboard", label: "Dashboard", capabilities: ["dashboard.view"] },
  { id: "program-book", label: "Program Book", capabilities: ["point_type.view", "point_type.manage"] },
  { id: "bank", label: "Bank & cycles", capabilities: ["bank.view", "bank.manage"] },
  { id: "credits", label: "Seed credits & ledger", capabilities: ["wallet.view", "wallet.adjust"] },
  { id: "members", label: "Members", capabilities: ["member.view", "member.manage", "member.credentials.manage"] },
  { id: "events", label: "Events & trigger schedules", capabilities: ["campaign.view", "campaign.manage", "campaign.execute", "event.view", "event.manage"] },
  { id: "rewards", label: "Rewards & voucher codes", capabilities: ["reward.view", "reward.manage", "coupon.view", "coupon.manage"] },
  { id: "recognition", label: "Recognition categories", capabilities: ["recognition.view", "recognition.manage"] },
  { id: "segments", label: "Segments", capabilities: ["segment.view", "segment.manage"] },
  { id: "badges", label: "Badges & yearly awards", capabilities: ["badge.view", "badge.manage"] },
  { id: "tiers", label: "Tiers", capabilities: ["tier.view", "tier.manage"] },
  { id: "notifications", label: "Notifications", capabilities: ["notification.view", "notification.manage"] },
  { id: "audit", label: "Audit", capabilities: ["audit.view"] },
  { id: "settings", label: "Setting & API access", capabilities: ["settings.view", "settings.manage", "api_key.view", "api_key.manage"] },
  { id: "documentation", label: "Documentation", capabilities: ["documentation.view", "documentation.manage"] },
  { id: "roles", label: "Roles & permissions", capabilities: ["permission.manage"] },
];
const visibleCapabilities = new Set(CAPABILITY_GROUPS.flatMap((group) => group.capabilities));

export function PermissionsPage(): JSX.Element {
  const { i18n } = useTranslation();
  const { systemName } = useSystemBranding();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("roles");
  const [drafts, setDrafts] = useState<Record<string, Record<string, boolean>>>({});
  const [accountDrafts, setAccountDrafts] = useState<Record<string, AccountDraft>>({});
  const [selectedPermissionRole, setSelectedPermissionRole] = useState<Role>("");
  const [roleLabelDraft, setRoleLabelDraft] = useState("");
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleError, setNewRoleError] = useState<string | null>(null);
  const [newAccount, setNewAccount] = useState({
    name: "",
    email: "",
    password: "",
    role: "OPERATOR" as ConfigurableRole,
  });
  const [newAccountErrors, setNewAccountErrors] = useState<Record<string, string>>({});
  const [editingAccount, setEditingAccount] = useState<AdminAccount | null>(null);
  const [accountDetails, setAccountDetails] = useState({ name: "", password: "", confirmPassword: "" });
  const [accountDetailsError, setAccountDetailsError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const permissions = useQuery({
    queryKey: ["admin", "permissions"],
    queryFn: () => fetchApi<PermissionData>("/admin/permissions"),
  });
  const accounts = useQuery({
    queryKey: ["admin", "users"],
    queryFn: () => fetchApi<AdminAccount[]>("/admin/users"),
  });

  useEffect(() => {
    const data = permissions.data;
    if (!data) return;
    setNewAccount((current) => ({ ...current, role: current.role.startsWith("CUSTOM_") && data.assignableRoles.includes(current.role) ? current.role : data.assignableRoles.find(role => role.startsWith("CUSTOM_")) ?? "" }));
    setDrafts(
      Object.fromEntries(
        data.roles.map((role) => [role.role, { ...role.permissions }]),
      ),
    );
    setSelectedPermissionRole((current) =>
      data.roles.some(role => role.role === current && role.role.startsWith("CUSTOM_"))
        ? current
        : data.roles.find(role => role.role.startsWith("CUSTOM_"))?.role ?? "",
    );
  }, [permissions.data]);

  useEffect(() => {
    if (!accounts.data) return;
    setAccountDrafts(
      Object.fromEntries(
        accounts.data.map((account) => [
          account.id,
          { role: account.ssoPendingApproval ? (permissions.data?.assignableRoles.includes(account.role) && account.role.startsWith("CUSTOM_") ? account.role : permissions.data?.assignableRoles.find(role => role.startsWith("CUSTOM_")) ?? "") : account.role, isActive: account.isActive },
        ]),
      ),
    );
  }, [accounts.data, permissions.data?.assignableRoles]);

  const save = useMutation({
    mutationFn: (role: ConfigurableRole) =>
      fetchApi(`/admin/permissions/${role}`, {
        method: "PATCH",
        body: JSON.stringify({ permissions: drafts[role] ?? {} }),
      }),
    onSuccess: async () => {
      setNotice(ui("Role permissions saved and audit logged."));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "permissions"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-me"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "me"] }),
      ]);
    },
    onError: (error: Error) => {
      setNotice(error.message);
    },
  });
  const createRole = useMutation({
    mutationFn: () => fetchApi<PermissionData["roles"][number]>("/admin/roles", {
      method: "POST",
      body: JSON.stringify({ label: newRoleName.trim() }),
    }),
    onSuccess: async (role) => {
      setNewRoleName("");
      setNewRoleError(null);
      setNotice(`${role.label} ${ui("role created. Set its permissions before assigning it to an administrator.")}`);
      await queryClient.invalidateQueries({ queryKey: ["admin", "permissions"] });
      setActiveTab("roles");
      setSelectedPermissionRole(role.role);
      window.requestAnimationFrame?.(() => document.getElementById("role-permissions-editor")?.scrollIntoView?.({ behavior: "smooth", block: "start" }));
    },
    onError: (error: Error) => {
      setNewRoleError(
        /admin[ _]role[ _]already[ _]exists/i.test(error.message)
          ? ui("A role with this name already exists. Choose a different name.")
          : /admin[ _]role[ _]name[ _]invalid/i.test(error.message)
            ? ui("Enter a role name containing letters or numbers.")
            : error.message,
      );
    },
  });
  function submitNewRole(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (createRole.isPending) return;
    if (newRoleName.trim().length < 2) {
      setNewRoleError(ui("Role name must contain at least 2 characters."));
      return;
    }
    setNewRoleError(null);
    setNotice(null);
    createRole.mutate();
  }
  const createAccount = useMutation({
    mutationFn: () =>
      fetchApi<AdminAccount>("/admin/users", {
        method: "POST",
        body: JSON.stringify(newAccount),
      }),
    onSuccess: async () => {
      setNewAccount({ name: "", email: "", password: "", role: permissions.data?.assignableRoles.find(role => role.startsWith("CUSTOM_")) ?? "" });
      setNewAccountErrors({});
      setNotice(ui("Administrator account created and audit logged."));
      await queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
    },
    onError: (error: Error) => {
      setNotice(error.message);
    },
  });

  function validateNewAccount(): Record<string, string> {
    const errors: Record<string, string> = {};
    if (!newAccount.name.trim()) errors.name = "Name is required.";
    if (!/^\S+@\S+\.\S+$/.test(newAccount.email.trim()))
      errors.email = "Enter a valid administrator email.";
    const passwordClasses = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z\d]/].filter((pattern) =>
      pattern.test(newAccount.password),
    ).length;
    if (newAccount.password.length < 12) errors.password = "Use at least 12 characters.";
    else if (passwordClasses < 3)
      errors.password = "Use at least 3 of lowercase, uppercase, number and symbol.";
    return errors;
  }

  function submitNewAccount(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const errors = validateNewAccount();
    setNewAccountErrors(errors);
    if (Object.keys(errors).length > 0) return;
    createAccount.mutate();
  }
  const permissionRole = permissions.data?.roles.find(
    (role) => role.role === selectedPermissionRole && role.role.startsWith("CUSTOM_"),
  );
  useEffect(() => {
    setRoleLabelDraft(permissionRole?.label ?? "");
  }, [permissionRole?.role, permissionRole?.label]);
  const renameRole = useMutation({
    mutationFn: () => fetchApi(`/admin/roles/${permissionRole?.role ?? ""}`, {
      method: "PATCH",
      body: JSON.stringify({ label: roleLabelDraft.trim() }),
    }),
    onSuccess: async () => {
      setNotice(ui("Role renamed and audit logged."));
      await queryClient.invalidateQueries({ queryKey: ["admin", "permissions"] });
    },
    onError: (error: Error) => setNotice(error.message),
  });
  const deleteRole = useMutation({
    mutationFn: (role: Role) => fetchApi(`/admin/roles/${encodeURIComponent(role)}`, { method: "DELETE" }),
    onSuccess: async () => {
      setNotice(ui("Custom role deleted."));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "permissions"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "users"] }),
      ]);
    },
    onError: (error: Error) => setNotice(
      /^admin[ _]role[ _]in[ _]use$/i.test(error.message)
        ? ui("This role is still assigned to an administrator or a saved workflow. Reassign those accounts or remove those references before deleting the role.")
        : error.message,
    ),
  });
  const confirmDeleteRole = (role: { role: Role; label: string }) => {
    if (!role.role.startsWith("CUSTOM_")) return;
    if (window.confirm(`${ui("Delete role")}: ${role.label}?\n${ui("Assigned roles cannot be deleted. Existing accounts and records will be kept.")}`)) {
      deleteRole.mutate(role.role);
    }
  };
  const approveAccount = useMutation({
    mutationFn: (account: AdminAccount) => fetchApi<AdminAccount>(`/admin/users/${encodeURIComponent(account.id)}`, {
      method: "PATCH",
      body: JSON.stringify({ role: accountDrafts[account.id]?.role ?? account.role, isActive: true, approveSso: true }),
    }),
    onSuccess: async () => {
      setNotice(ui("SSO account approved. The administrator can sign in with Microsoft 365 again."));
      await queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
    },
    onError: async (error: Error) => { setNotice(error.message); await queryClient.invalidateQueries({ queryKey: ["admin", "users"] }); },
  });
  const updateAccount = useMutation({
    mutationFn: (account: AdminAccount) =>
      fetchApi<AdminAccount>(`/admin/users/${account.id}`, {
        method: "PATCH",
        body: JSON.stringify(accountDrafts[account.id]),
      }),
    onSuccess: async () => {
      setNotice(ui("Administrator role and status saved immediately."));
      await queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-me"] });
    },
    onError: (error: Error) => {
      setNotice(error.message);
    },
  });

  const closeAccountEditor = () => {
    setEditingAccount(null);
    setAccountDetails({ name: "", password: "", confirmPassword: "" });
    setAccountDetailsError(null);
  };
  const saveAccountDetails = useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: { name?: string; password?: string } }) =>
      fetchApi<AdminAccount>(`/admin/users/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(changes) }),
    onSuccess: async () => {
      closeAccountEditor();
      setNotice(ui("Administrator account updated."));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "users"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-me"] }),
      ]);
    },
    onError: (error: Error) => setAccountDetailsError(error.message),
  });
  const submitAccountDetails = (event: FormEvent) => {
    event.preventDefault();
    if (!editingAccount || saveAccountDetails.isPending) return;
    setAccountDetailsError(null);
    const name = accountDetails.name.trim();
    const password = accountDetails.password;
    if (!name || name.length > 160) { setAccountDetailsError(ui("Enter a name between 1 and 160 characters.")); return; }
    if (password && (password.length < 12 || password.length > 200 || [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z\d]/].filter(pattern => pattern.test(password)).length < 3)) {
      setAccountDetailsError(ui("Use 12–200 characters and at least 3 of lowercase, uppercase, number and symbol.")); return;
    }
    if (password !== accountDetails.confirmPassword) { setAccountDetailsError(ui("Passwords do not match.")); return; }
    const changes = { ...(name !== editingAccount.name ? { name } : {}), ...(password ? { password } : {}) };
    if (Object.keys(changes).length === 0) { closeAccountEditor(); return; }
    saveAccountDetails.mutate({ id: editingAccount.id, changes });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-bold">
          <ShieldCheck />{ui("Roles & permissions")}</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          {ui("Create roles for your company and choose each permission explicitly. Every custom role has the same permission options. Owner remains the protected installation account; existing accounts keep their previous roles until reassigned.")}
        </p>
      </div>
      {notice && (
        <div role="status" className="rounded-md border bg-muted p-3 text-sm">
          {notice}
        </div>
      )}
      {permissions.isError && (
        <div role="alert" className="rounded-md border border-destructive p-3 text-sm text-destructive">{ui("Roles and permissions could not be loaded. Check your access and try again.")} <Button type="button" variant="link" onClick={()=>void permissions.refetch()}>{ui("Try again")}</Button></div>
      )}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid h-auto w-full grid-cols-3 gap-1" aria-label={ui("Roles and permissions sections")}>
          <TabsTrigger value="roles" className="min-h-11 whitespace-normal px-2 text-xs sm:text-sm">{ui("Roles & permissions")}</TabsTrigger>
          <TabsTrigger value="accounts" className="min-h-11 whitespace-normal px-2 text-xs sm:text-sm">{ui("Administrator accounts")}</TabsTrigger>
          <TabsTrigger value="sso" className="min-h-11 gap-2 whitespace-normal px-2 text-xs sm:text-sm">{ui("SSO approvals")}{(accounts.data ?? []).some((account) => account.ssoPendingApproval) && <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-xs font-semibold text-white">{accounts.data?.filter((account) => account.ssoPendingApproval).length}</span>}</TabsTrigger>
        </TabsList>
        <TabsContent value="roles" className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{ui("Create a role")}</CardTitle>
          <CardDescription>{ui("Create a custom role and choose the permissions it needs. New roles start with no access.")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={submitNewRole} noValidate>
            <div className="min-w-0 flex-1 space-y-2">
              <Label htmlFor="new-role-name">{ui("Role name")}</Label>
              <Input id="new-role-name" value={newRoleName} maxLength={80} placeholder={ui("For example: Finance")} disabled={createRole.isPending} aria-invalid={Boolean(newRoleError)} aria-describedby={newRoleError ? "new-role-error" : "new-role-help"} onChange={(event) => { setNewRoleName(event.target.value); setNewRoleError(null); }} />
              <p id="new-role-help" className="text-xs text-muted-foreground">{ui("Custom roles start with no capabilities.")}</p>
              {newRoleError && <p id="new-role-error" role="alert" className="text-sm text-destructive">{newRoleError}</p>}
            </div>
            <Button type="submit" disabled={createRole.isPending || !permissions.data || permissions.isError} disabledReason={ui(createRole.isPending ? "Creating role…" : "Wait for roles and permissions to load successfully.")}><Plus className="h-4 w-4" />{ui(createRole.isPending ? "Creating role…" : "Create role")}</Button>
          </form>
        </CardContent>
      </Card>
      <div id="role-permissions-editor" className="scroll-mt-4 space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>{ui("Set permissions by role")}</CardTitle>
            <CardDescription>{ui("Select a role to view and edit only its permissions.")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!permissions.isPending && !permissions.isError && !permissions.data?.roles.some(role => role.role.startsWith("CUSTOM_")) && <p role="status" className="text-sm text-muted-foreground">{ui("No custom roles yet. Create a role above, then choose its permissions.")}</p>}
            <div className="flex flex-wrap gap-2">
              {(permissions.data?.roles ?? []).filter((role) => role.role.startsWith("CUSTOM_")).map((role) => (
                <Button
                  key={role.role}
                  type="button"
                  size="sm"
                  variant={selectedPermissionRole === role.role ? "default" : "outline"}
                  aria-pressed={selectedPermissionRole === role.role}
                  onClick={() => {
                    setSelectedPermissionRole(role.role);
                  }}
                >
                  {role.label}
                </Button>
              ))}
            </div>
            {(permissions.data?.roles ?? []).some((role) => role.role.startsWith("CUSTOM_")) && (
              <section className="space-y-2 border-t pt-4" aria-label={ui("Custom roles")}>
                <h3 className="font-medium">{ui("Custom roles")}</h3>
                <p className="text-sm text-muted-foreground">{ui("Only custom roles can be deleted. Reassign any accounts using a role before deleting it.")}</p>
                {permissions.data?.roles.filter((role) => role.role.startsWith("CUSTOM_")).map((role) => (
                  <div key={role.role} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
                    <span className="min-w-0 break-words">{role.label}</span>
                    <Button type="button" variant="destructive" size="sm" disabled={deleteRole.isPending} aria-label={`${ui("Delete role")}: ${role.label}`} onClick={() => confirmDeleteRole(role)}>
                      <Trash2 className="h-4 w-4" />{ui("Delete role")}
                    </Button>
                  </div>
                ))}
              </section>
            )}
          </CardContent>
        </Card>
        {permissionRole && (() => {
          const immutable = permissionRole.role === "OWNER";
          const rolePermissions = drafts[permissionRole.role] ?? permissionRole.permissions;
          const allCapabilities = (permissions.data?.capabilities ?? []).filter(capability => visibleCapabilities.has(capability));
          const enabledCount = allCapabilities.filter((capability) => rolePermissions[capability]).length;
          const updateCapabilities = (capabilities: string[], enabled: boolean) => {
            setDrafts((current) => {
              const nextRolePermissions = { ...(current[permissionRole.role] ?? permissionRole.permissions) };
              for (const capability of capabilities) nextRolePermissions[capability] = enabled;
              return { ...current, [permissionRole.role]: nextRolePermissions };
            });
          };
          const groupedCapabilities = new Set(CAPABILITY_GROUPS.flatMap((group) => group.capabilities));
          const otherCapabilities = allCapabilities.filter(
            (capability) => !groupedCapabilities.has(capability),
          );
          const capabilityGroups = otherCapabilities.length > 0
            ? [...CAPABILITY_GROUPS, { id: "other", label: "Other permissions", capabilities: otherCapabilities }]
            : CAPABILITY_GROUPS;
          return (
            <Card>
              <CardHeader>
                <CardTitle>{permissionRole.label}</CardTitle>
                <CardDescription>
                  {ui("Every custom role has the same permission options. Enable only the access this role needs.")}
                </CardDescription>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-muted-foreground">
                    {enabledCount} / {allCapabilities.length} {ui("permissions enabled")}
                  </p>
                  {!immutable && allCapabilities.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={save.isPending}
                      onClick={() => updateCapabilities(allCapabilities, enabledCount !== allCapabilities.length)}
                    >
                      {enabledCount === allCapabilities.length
                        ? ui("Clear all permissions")
                        : ui("Select all permissions")}
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {!permissionRole.role.startsWith("CUSTOM_") && (
                  <div className="space-y-2 rounded-md border p-3">
                    <Button type="button" variant="outline" disabled disabledReason={ui("This is a system role in the Owner → Super Admin → Admin / Auditor account structure. System roles cannot be deleted; only custom roles can be deleted.")}>
                      <Trash2 className="h-4 w-4" />{ui("Delete role")}
                    </Button>
                  </div>
                )}
                {permissionRole.role.startsWith("CUSTOM_") && (
                  <div className="flex flex-wrap gap-2 rounded-md border p-3">
                    <Input aria-label={ui("Role name")} value={roleLabelDraft} maxLength={80} onChange={(event) => setRoleLabelDraft(event.target.value)} />
                    <Button type="button" variant="outline" disabled={renameRole.isPending || roleLabelDraft.trim().length < 2 || roleLabelDraft.trim() === permissionRole.label} onClick={() => renameRole.mutate()}><Pencil className="mr-1 h-4 w-4" />{ui("Rename role")}</Button>
                  </div>
                )}
                <Accordion
                  key={permissionRole.role}
                  type="multiple"
                  defaultValue={["members"]}
                  className="space-y-2"
                >
                  {capabilityGroups.map((group) => {
                    const capabilities = allCapabilities.filter((capability) =>
                      group.capabilities.includes(capability),
                    );
                    if (capabilities.length === 0) return null;
                    const groupEnabledCount = capabilities.filter(
                      (capability) => rolePermissions[capability] ?? false,
                    ).length;
                    return (
                      <AccordionItem key={group.id} value={group.id} className="rounded-md border px-4">
                        <div className="flex items-center gap-3">
                          <div className="min-w-0 flex-1">
                            <AccordionTrigger className="hover:no-underline">
                              <span className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left">
                                <span>{ui(group.label)}</span>
                                <span className="shrink-0 text-xs font-normal text-muted-foreground">
                                  {groupEnabledCount}/{capabilities.length} {ui("enabled")}
                                </span>
                              </span>
                            </AccordionTrigger>
                          </div>
                          {!immutable && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="shrink-0"
                              disabled={save.isPending}
                              aria-label={`${groupEnabledCount === capabilities.length ? ui("Clear all") : ui("Select all")} ${ui(group.label)}`}
                              onClick={() => updateCapabilities(capabilities, groupEnabledCount !== capabilities.length)}
                            >
                              {groupEnabledCount === capabilities.length ? ui("Clear all") : ui("Select all")}
                            </Button>
                          )}
                        </div>
                        <AccordionContent>
                          <div className="grid gap-2 md:grid-cols-2">
                            {capabilities.map((capability) => {
                              const copy = CAPABILITY_COPY[capability] ?? {
                                label: capability,
                                description: `Controls ${capability}.`,
                              };
                              const id = `${permissionRole.role}-${capability}`;
                              return (
                                <div
                                  key={capability}
                                  className="flex items-center justify-between gap-3 rounded-md border p-3"
                                >
                                  <Label htmlFor={id} data-help={ui(copy.description)} className="leading-snug">
                                    {ui(copy.label)}
                                  </Label>
                                  <Switch
                                    id={id}
                                    checked={rolePermissions[capability] ?? false}
                                    disabled={immutable}
                                    onCheckedChange={(checked) => updateCapabilities([capability], checked)}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </AccordionContent>
                      </AccordionItem>
                    );
                  })}
                </Accordion>
                {!immutable && (
                  <Button
                    className="w-full"
                    disabled={save.isPending}
                    onClick={() => {
                      save.mutate(permissionRole.role as ConfigurableRole);
                    }}
                  >
                    {save.isPending ? ui("Saving…") : `${ui("Save")} ${permissionRole.label}`}
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })()}
      </div>
        </TabsContent>
        <TabsContent value="accounts" className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserCog className="h-5 w-5" />{ui("Administrator accounts")}</CardTitle>
          <CardDescription>
            {ui("Create and manage approved administrator accounts here. Review new Microsoft 365 requests in the SSO approvals tab.")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <form
            className="grid gap-3 rounded-md border p-4 md:grid-cols-2 xl:grid-cols-5"
            onSubmit={submitNewAccount}
            noValidate
          >
            <div>
              <Label htmlFor="admin-name" data-help={ui("Display name for this administrator.")}>{ui("Name")}</Label>
              <Input
                id="admin-name"
                value={newAccount.name}
                aria-invalid={Boolean(newAccountErrors.name)}
                aria-describedby={newAccountErrors.name ? "admin-name-error" : undefined}
                onChange={(event) => {
                  setNewAccount((current) => ({ ...current, name: event.target.value }));
                }}
              />
              {newAccountErrors.name && (
                <p id="admin-name-error" className="text-xs text-destructive">
                  {newAccountErrors.name}
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="admin-email" data-help={ui("Unique email used to sign in to Admin.")}>{ui("Email")}</Label>
              <Input
                id="admin-email"
                type="email"
                value={newAccount.email}
                aria-invalid={Boolean(newAccountErrors.email)}
                aria-describedby={newAccountErrors.email ? "admin-email-error" : undefined}
                onChange={(event) => {
                  setNewAccount((current) => ({ ...current, email: event.target.value }));
                }}
              />
              {newAccountErrors.email && (
                <p id="admin-email-error" className="text-xs text-destructive">
                  {newAccountErrors.email}
                </p>
              )}
            </div>
            <div>
              <Label
                htmlFor="admin-password"
                data-help={(i18n.resolvedLanguage ?? i18n.language).startsWith("en")
                  ? `Temporary password with at least 12 characters. Share it outside ${systemName}.`
                  : `Mật khẩu tạm thời có ít nhất 12 ký tự. Chia sẻ mật khẩu bên ngoài ${systemName}.`}
              >{ui("Temporary password")}</Label>
              <Input
                id="admin-password"
                type="password"
                minLength={12}
                value={newAccount.password}
                aria-invalid={Boolean(newAccountErrors.password)}
                aria-describedby="admin-password-help"
                onChange={(event) => {
                  setNewAccount((current) => ({ ...current, password: event.target.value }));
                }}
              />
              <p id="admin-password-help" className="text-xs text-muted-foreground">{ui("At least 12 characters and 3 character classes.")}</p>
              {newAccountErrors.password && (
                <p className="text-xs text-destructive">{newAccountErrors.password}</p>
              )}
            </div>
            <div>
              <Label htmlFor="admin-role" data-help={ui("Role whose capability matrix applies.")}>{ui("Role")}</Label>
              <select
                id="admin-role"
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={newAccount.role}
                onChange={(event) => {
                  setNewAccount((current) => ({
                    ...current,
                    role: event.target.value as ConfigurableRole,
                  }));
                }}
              >
                <option value="" disabled>{ui("Select a custom role")}</option>
                {(permissions.data?.roles ?? [])
                  .filter((role) => role.role.startsWith("CUSTOM_") && permissions.data?.assignableRoles.includes(role.role))
                  .map((role) => (
                    <option key={role.role} value={role.role}>{role.label}</option>
                  ))}
              </select>
            </div>
            <Button type="submit" className="self-end" disabled={createAccount.isPending || !newAccount.role} disabledReason={ui(createAccount.isPending ? "Creating…" : "Create a role and choose its permissions first.")}>
              <Plus className="h-4 w-4" /> {createAccount.isPending ? ui("Creating…") : ui("Create administrator")}
            </Button>
          </form>

          <div className="space-y-3">
            {accounts.isLoading && <p className="text-sm text-muted-foreground">{ui("Loading users…")}</p>}
            {accounts.isError && (
              <p className="text-sm text-destructive">{ui("Administrator accounts could not be loaded.")}</p>
            )}
            {accounts.isLoading && <p role="status" className="text-sm text-muted-foreground">{ui("Loading administrator accounts…")}</p>}
            {accounts.isError && <p role="alert" className="text-sm text-destructive">{ui("Administrator accounts could not be loaded.")} <Button type="button" variant="link" onClick={()=>void accounts.refetch()}>{ui("Try again")}</Button></p>}
            {(accounts.data ?? []).filter((account) => !account.ssoPendingApproval).map((account) => {
              const immutable = account.role === "OWNER";
              const canManage = !immutable && Boolean((permissions.data?.manageableRoles ?? permissions.data?.assignableRoles)?.includes(account.role));
              const readOnlyReason = ui(immutable ? "Owner accounts are protected." : "Your role cannot manage this account.");
              const draft = accountDrafts[account.id] ?? {
                role: account.role,
                isActive: account.isActive,
              };
              return (
                <div
                  key={account.id}
                  className="grid items-end gap-3 rounded-md border p-4 md:grid-cols-[minmax(0,2fr)_minmax(10rem,1fr)_auto_auto]"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{account.name}</p>
                    <p className="truncate text-sm text-muted-foreground">{account.email}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {ui("Last login:")} {" "}
                      {account.lastLoginAt
                        ? new Date(account.lastLoginAt).toLocaleString(i18n.language)
                        : ui("Never")}
                    </p>
                    {!canManage && <p className="mt-1 text-xs text-muted-foreground">{readOnlyReason}</p>}
                    <p className="text-xs text-muted-foreground">{ui("Created by")}: {account.createdBy ? `${account.createdBy.name}${account.createdBy.email ? ` · ${account.createdBy.email}` : ""}` : ui("System / legacy")}</p>
                  </div>
                  <div>
                    <Label
                      htmlFor={`account-role-${account.id}`}
                      data-help={ui("Changing role applies the selected capability matrix on the next request.")}
                    >{ui("Assigned role")}</Label>
                    <select
                      id={`account-role-${account.id}`}
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm disabled:opacity-60"
                      value={draft.role}
                      disabled={!canManage}
                      onChange={(event) => {
                        setAccountDrafts((current) => ({
                          ...current,
                          [account.id]: {
                            ...draft,
                            role: event.target.value as ConfigurableRole,
                          },
                        }));
                      }}
                    >
                      {!permissions.data?.assignableRoles.includes(account.role) && <option value={account.role}>{account.roleLabel}{immutable ? "" : ` · ${ui("Previous role")}`}</option>}
                      {(permissions.data?.roles ?? [])
                        .filter(role => role.role.startsWith("CUSTOM_") && permissions.data?.assignableRoles.includes(role.role))
                        .map(role => <option key={role.role} value={role.role}>{role.label}</option>)}
                    </select>
                  </div>
                  <div className="flex h-10 items-center gap-2">
                    <Label
                      htmlFor={`account-active-${account.id}`}
                      data-help={ui("Inactive administrators cannot use Admin; their active sessions are revoked.")}
                    >{ui("Active")}</Label>
                    <Switch
                      id={`account-active-${account.id}`}
                      checked={draft.isActive}
                      disabled={!canManage}
                      onCheckedChange={(checked) => {
                        setAccountDrafts((current) => ({
                          ...current,
                          [account.id]: { ...draft, isActive: checked },
                        }));
                      }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2 md:flex-col">
                    {canManage && <Button type="button" variant="outline" onClick={() => {
                      setEditingAccount(account);
                      setAccountDetails({ name: account.name, password: "", confirmPassword: "" });
                      setAccountDetailsError(null);
                    }}><Pencil className="h-4 w-4" />{ui("Edit account")}</Button>}
                  <Button
                    variant="outline"
                    disabled={!canManage || updateAccount.isPending}
                    disabledReason={!canManage ? readOnlyReason : undefined}
                    onClick={() => {
                      updateAccount.mutate(account);
                    }}
                  >
                    {!canManage ? ui("Read only") : ui("Save user")}
                  </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
        </TabsContent>
        <TabsContent value="sso" className="space-y-4">
      {(accounts.data ?? []).some((account) => account.ssoPendingApproval) && (
        <Card id="pending-sso-accounts">
          <CardHeader>
            <CardTitle>{ui("SSO accounts awaiting approval")} ({accounts.data?.filter((account) => account.ssoPendingApproval).length})</CardTitle>
            <CardDescription>{ui("These accounts have verified Microsoft 365 sign-in but cannot access Admin until approved. Choose a role, then approve access.")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">{ui("Choose a custom role with the access this administrator needs.")}</p>
            {(accounts.data ?? []).filter((account) => account.ssoPendingApproval).map((account) => {
              const role = accountDrafts[account.id]?.role ?? "";
              const validRole = Boolean(permissions.data?.assignableRoles.includes(role));
              return <div key={account.id} className="grid items-end gap-3 rounded-md border p-4 md:grid-cols-[minmax(0,2fr)_minmax(10rem,1fr)_auto]">
                <div className="min-w-0"><p className="break-words font-medium">{account.name}</p><p className="break-all text-sm text-muted-foreground">{account.email}</p><p className="mt-1 text-xs text-muted-foreground">{ui("Awaiting approval")}</p></div>
                <div className="space-y-2"><Label htmlFor={`pending-sso-role-${account.id}`}>{ui("Assigned role")}</Label><select id={`pending-sso-role-${account.id}`} className="h-10 w-full rounded-md border bg-background px-3 text-sm" disabled={approveAccount.isPending || !permissions.data} value={role} onChange={(event) => setAccountDrafts((current) => ({ ...current, [account.id]: { role: event.target.value, isActive: false } }))}><option value="" disabled>{ui("Select a custom role")}</option>{permissions.data?.roles.filter((item) => item.role.startsWith("CUSTOM_") && permissions.data?.assignableRoles.includes(item.role)).map((item) => <option key={item.role} value={item.role}>{item.label}</option>)}</select></div>
                <Button type="button" disabled={approveAccount.isPending || !validRole} disabledReason={ui(approveAccount.isPending ? "Approving access…" : "Create a role and choose its permissions first.")} onClick={() => { setNotice(null); approveAccount.mutate(account); }}>{ui(approveAccount.isPending && approveAccount.variables?.id === account.id ? "Approving access…" : "Approve access")}</Button>
              </div>;
            })}
          </CardContent>
        </Card>
      )}
          {!(accounts.data ?? []).some((account) => account.ssoPendingApproval) && <Card><CardHeader><CardTitle>{ui("SSO accounts awaiting approval")}</CardTitle></CardHeader><CardContent><p role={accounts.isError ? "alert" : "status"} className="text-sm text-muted-foreground">{ui(accounts.isPending ? "Loading administrator accounts…" : accounts.isError ? "Administrator accounts could not be loaded." : "No SSO accounts are awaiting approval.")}</p>{accounts.isError && <Button type="button" variant="link" onClick={() => void accounts.refetch()}>{ui("Try again")}</Button>}</CardContent></Card>}
        </TabsContent>
      </Tabs>
      <Dialog open={Boolean(editingAccount)} onOpenChange={(open) => { if (!open && !saveAccountDetails.isPending) closeAccountEditor(); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{ui("Edit administrator account")}</DialogTitle>
            <DialogDescription>{editingAccount?.email}</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitAccountDetails} className="space-y-4" noValidate>
            <div className="space-y-2"><Label htmlFor="edit-admin-name">{ui("Name")}</Label><Input id="edit-admin-name" value={accountDetails.name} maxLength={160} disabled={saveAccountDetails.isPending} onChange={event => setAccountDetails(current => ({ ...current, name: event.target.value }))} autoComplete="name" /></div>
            <div className="space-y-2"><Label htmlFor="edit-admin-password">{ui("New password (optional)")}</Label><Input id="edit-admin-password" type="password" value={accountDetails.password} maxLength={200} disabled={saveAccountDetails.isPending} onChange={event => setAccountDetails(current => ({ ...current, password: event.target.value }))} autoComplete="new-password" aria-describedby="edit-admin-password-help" /><p id="edit-admin-password-help" className="text-xs text-muted-foreground">{ui("Leave blank to keep the current password. A new password must use 12–200 characters and at least 3 of lowercase, uppercase, number and symbol. Resetting it signs this account out of all sessions. Microsoft SSO passwords are managed by Microsoft.")}</p></div>
            <div className="space-y-2"><Label htmlFor="edit-admin-confirm-password">{ui("Confirm new password")}</Label><Input id="edit-admin-confirm-password" type="password" value={accountDetails.confirmPassword} maxLength={200} disabled={saveAccountDetails.isPending} onChange={event => setAccountDetails(current => ({ ...current, confirmPassword: event.target.value }))} autoComplete="new-password" /></div>
            {accountDetailsError && <p role="alert" className="text-sm text-destructive">{accountDetailsError}</p>}
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={saveAccountDetails.isPending} onClick={closeAccountEditor}>{ui("Cancel")}</Button><Button type="submit" disabled={saveAccountDetails.isPending}>{ui(saveAccountDetails.isPending ? "Saving…" : "Save changes")}</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
