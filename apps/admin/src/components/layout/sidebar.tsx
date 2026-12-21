import { ui } from "@/lib/ui-text";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  ChevronDown,
  Download,
  Gift,
  History,
  LayoutDashboard,
  LogOut,
  Megaphone,
  PieChart,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  UserRound,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, useLocation } from "react-router-dom";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { adminLogout, fetchApi, isAdminAuthenticated, updateAdminLocale } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { useSystemBranding } from "@/lib/system-branding";

interface AdminSidebarProfile {
  id: string;
  name: string;
  email: string;
  locale: string;
  capabilities: Record<string, boolean>;
}

const EXPORTABLE_CAPABILITIES = [
  "member.view", "wallet.view", "bank.view", "point_type.view",
  "campaign.view", "event.view", "coupon.view", "reward.view",
  "segment.view", "tier.view", "badge.view",
  "audit.view", "notification.view",
  "recognition.view",
];

interface SidebarItem {
  to: string;
  label: string;
  icon?: LucideIcon;
  end?: boolean;
  capability: string;
  badgeCount?: number;
  badgeLabel?: string;
}

function SidebarLink({ item, nested = false }: { item: SidebarItem; nested?: boolean }): JSX.Element {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn(
          nested
            ? "flex items-center rounded-md px-3 py-2 text-sm transition-colors"
            : "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
          isActive
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
        )
      }
    >
      {Icon && !nested && <Icon className="h-4 w-4 shrink-0" />}
      <span className="min-w-0 flex-1">{item.label}</span>
      {item.badgeCount !== undefined && item.badgeCount > 0 && (
        <span className="ml-2 inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white" aria-label={`${item.badgeCount} ${item.badgeLabel ?? ui("notifications")}`}>
          {item.badgeCount > 99 ? "99+" : item.badgeCount}
        </span>
      )}
    </NavLink>
  );
}

function SidebarDropdown({
  label,
  icon: Icon,
  items,
  open,
  active,
  onToggle,
  notificationCount = 0,
  notificationLabel = ui("pending approvals"),
}: {
  label: string;
  icon: LucideIcon;
  items: SidebarItem[];
  open: boolean;
  active: boolean;
  onToggle: () => void;
  notificationCount?: number;
  notificationLabel?: string;
}): JSX.Element | null {
  const panelId = useId();
  if (items.length === 0) return null;
  return (
    <div className="space-y-1">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        className={cn(
          "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
          active
            ? "bg-accent text-accent-foreground"
            : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
        )}
        onClick={onToggle}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className="flex-1 text-left">{label}</span>
        {notificationCount > 0 && <span className="h-2 w-2 rounded-full bg-red-600" aria-label={`${notificationCount} ${notificationLabel}`} />}
        <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div id={panelId} className="ml-5 space-y-1 border-l pl-3">
          {items.map((item) => (
            <SidebarLink key={item.to} item={item} nested />
          ))}
        </div>
      )}
    </div>
  );
}

export function Sidebar({ embedded = false }: { embedded?: boolean }): JSX.Element {
  const { systemName, logoUrl } = useSystemBranding();
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const location = useLocation();
  const [localeSaveFailed, setLocaleSaveFailed] = useState(false);
  const [localeSaving, setLocaleSaving] = useState(false);
  const [membersOpen, setMembersOpen] = useState(
    () =>
      location.pathname.startsWith("/members") ||
      location.pathname.startsWith("/member-fields") ||
      location.pathname.startsWith("/credits/import"),
  );
  const [automationOpen, setAutomationOpen] = useState(
    () =>
      location.pathname.startsWith("/notification-templates") ||
      location.pathname.startsWith("/settings") || location.pathname.startsWith("/permissions"),
  );
  const [campaignsOpen, setCampaignsOpen] = useState(
    () =>
      location.pathname.startsWith("/campaigns") ||
      location.pathname.startsWith("/coupons") ||
      location.pathname.startsWith("/rewards"),
  );
  const [creditsOpen, setCreditsOpen] = useState(
    () =>
      ["/credits/banks", "/credit-policy"].some((path) => location.pathname.startsWith(path)) ||
      location.pathname.startsWith("/point-types"),
  );
  const [recognitionOpen, setRecognitionOpen] = useState(() => ["/credits/categories", "/badges", "/year-end-awards", "/tiers", "/segments"].some((path) => location.pathname.startsWith(path)));
  const authenticated = isAdminAuthenticated();
  const admin = useQuery({
    queryKey: ["admin-me"],
    queryFn: () => fetchApi<AdminSidebarProfile>("/admin/me"),
    enabled: authenticated,
    staleTime: 0,
    refetchInterval: 30_000,
  });
  const canSee = ({ capability }: SidebarItem): boolean => {
    if (!authenticated || !admin.data) return false;
    if (capability === "exports.view") {
      return EXPORTABLE_CAPABILITIES.some((item) => admin.data?.capabilities[item] === true);
    }
    if (capability === "events.access") return ["campaign.view", "event.view", "event.manage"].some((key) => admin.data?.capabilities[key] === true);
    if (capability === "collection.view") return admin.data?.capabilities["reward.view"] === true;
    if (capability === "approval.inbox") {
      return admin.data.capabilities["approval.inbox"] === true || admin.data.capabilities["approval.view"] === true;
    }
    if (capability === "customization.access") return admin.data.capabilities["custom_document.view"] === true || admin.data.capabilities["customization.manage"] === true;
    return admin.data?.capabilities[capability] === true;
  };
  const filterLinks = (items: SidebarItem[]): SidebarItem[] => items.filter(canSee);
  const links = filterLinks([
    {
      to: "/",
      label: t("navigation.dashboard"),
      icon: LayoutDashboard,
      end: true,
      capability: "dashboard.view",
    },
    { to: "/credits/ledger", label: ui("Credit ledger"), icon: History, capability: "wallet.view" },
    { to: "/logs", label: ui("Logs"), icon: History, capability: "audit.view" },
    { to: "/exports", label: ui("Data export"), icon: Download, capability: "exports.view" },
  ]);
  const membersLinks = filterLinks([
    { to: "/members", label: t("navigation.members"), icon: Users, capability: "member.view" },
    { to: "/member-fields", label: ui("Member fields"), icon: SlidersHorizontal, capability: "member.manage" },
    { to: "/credits/import", label: ui("Member import"), capability: "member.manage" },
  ]);
  const automationLinks = filterLinks([
    {
      to: "/permissions",
      label: t("navigation.rolesPermissions"),
      icon: ShieldCheck,
      capability: "permission.manage",
    },

    {
      to: "/settings",
      label: t("navigation.settings"),
      icon: Settings,
      capability: "settings.view",
    },
    { to: "/notification-templates", label: ui("Notification templates"), icon: Bell, capability: "notification.view" },
  ]);
  const campaignLinks = filterLinks([
    {
      to: "/campaigns",
      label: ui("Events"),
      icon: Megaphone,
      capability: "events.access",
    },
    {
      to: "/rewards",
      label: ui("Rewards"),
      icon: Gift,
      capability: "collection.view",
    },
  ]);
  const recognitionLinks = filterLinks([
    { to: "/credits/categories", label: ui("Recognition categories"), capability: "recognition.view" },
    { to: "/badges", label: t("navigation.badges"), icon: Award, capability: "badge.view" },
    { to: "/year-end-awards", label: ui("Year-end appreciation awards"), capability: "badge.view" },
    { to: "/tiers", label: t("navigation.tiers"), icon: BarChart3, capability: "tier.view" },
    { to: "/segments", label: t("navigation.segments"), icon: PieChart, capability: "segment.view" },
  ]);
  const broadcastLinks = filterLinks([
    { to: "/notification-broadcasts", label: ui("Broadcasts"), icon: Bell, capability: "notification.view" },
  ]);
  const creditLinks = filterLinks([
    { to: "/credit-policy", label: ui("Program Book"), capability: "point_type.view" },
    { to: "/credits/banks", label: ui("Bank & cycles"), capability: "bank.view" },
  ]);
  const membersSectionActive =
    location.pathname.startsWith("/members") ||
    location.pathname.startsWith("/member-fields") ||
    location.pathname.startsWith("/credits/import");
  const automationSectionActive =
    location.pathname.startsWith("/notification-templates") ||
    location.pathname.startsWith("/settings") || location.pathname.startsWith("/permissions");
  const campaignsSectionActive =
    location.pathname.startsWith("/campaigns") ||
    location.pathname.startsWith("/coupons") ||
    location.pathname.startsWith("/rewards");
  const creditSectionActive =
    ["/credits/banks", "/credit-policy"].some((path) => location.pathname.startsWith(path)) ||
    location.pathname.startsWith("/point-types");

  const recognitionSectionActive = ["/credits/categories", "/badges", "/year-end-awards", "/tiers", "/segments"].some((path) => location.pathname.startsWith(path));
  const reportingLinks = links.filter(({ to }) => !["/", "/permissions"].includes(to));
  const seedLinks = filterLinks([{ to: "/credits/wallets", label: ui("Seed credits"), icon: WalletCards, capability: "wallet.adjust" }]);

  // Links from a dashboard or another page should reveal their destination group.
  useEffect(() => {
    if (membersSectionActive) setMembersOpen(true);
    if (automationSectionActive) setAutomationOpen(true);
    if (campaignsSectionActive) setCampaignsOpen(true);
    if (creditSectionActive) setCreditsOpen(true);
    if (recognitionSectionActive) setRecognitionOpen(true);
  }, [location.pathname, membersSectionActive, automationSectionActive, campaignsSectionActive, creditSectionActive, recognitionSectionActive]);

  async function handleLocaleChange(locale: string): Promise<void> {
    if (locale !== "vi-VN" && locale !== "en-US") return;
    if (!admin.data?.id) {
      setLocaleSaveFailed(true);
      return;
    }
    setLocaleSaveFailed(false);
    setLocaleSaving(true);
    try {
      await updateAdminLocale(locale, admin.data.id);
      queryClient.setQueryData<AdminSidebarProfile>(["admin-me"], (current) =>
        current ? { ...current, locale } : current,
      );
      queryClient.setQueryData<{ id: string; locale: string; capabilities?: Record<string, boolean> }>(["admin", "me"], (current) =>
        current ? { ...current, locale } : current,
      );
      void queryClient.invalidateQueries({ queryKey: ["admin", "notifications", "activity"] });
      setLocaleSaving(false);
      await i18n.changeLanguage(locale);
    } catch (error) {
      console.error("Could not save admin locale preference.", error);
      setLocaleSaveFailed(true);
      setLocaleSaving(false);
    }
  }

  return (
    <aside className={cn("flex flex-col bg-background", embedded ? "h-full min-h-0 w-full" : "fixed left-0 top-0 z-40 h-dvh w-64 border-r")}>
      <div className="flex h-14 items-center gap-2 border-b px-6">
        {logoUrl && <img src={logoUrl} alt="" className="h-8 w-8 shrink-0 object-contain" />}
        <span className="min-w-0 truncate text-lg font-semibold" title={systemName}>{systemName}</span>
      </div>
      <nav aria-label={ui("Main navigation")} className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {links.filter(({ to }) => to === "/").map((item) => <SidebarLink key={item.to} item={item} />)}
        {(creditLinks.length > 0 || automationLinks.length > 0) && <p className="px-3 pb-1 pt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{ui("Program setup")}</p>}
        <SidebarDropdown label={ui("Policy & bank")} icon={WalletCards} items={creditLinks} open={creditsOpen} active={creditSectionActive} onToggle={() => setCreditsOpen((open) => !open)} />
        <SidebarDropdown label={ui("Setting")} icon={Settings} items={automationLinks} open={automationOpen} active={automationSectionActive} onToggle={() => setAutomationOpen((open) => !open)} />
        {(membersLinks.length > 0 || seedLinks.length > 0 || campaignLinks.length > 0 || recognitionLinks.length > 0 || broadcastLinks.length > 0) && <p className="px-3 pb-1 pt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{ui("Operations")}</p>}
        {seedLinks.map((item) => <SidebarLink key={item.to} item={item} />)}
        <SidebarDropdown label={ui("Members")} icon={Users} items={membersLinks} open={membersOpen} active={membersSectionActive} onToggle={() => setMembersOpen((open) => !open)} />
        <SidebarDropdown label={ui("Events & rewards")} icon={Megaphone} items={campaignLinks} open={campaignsOpen} active={campaignsSectionActive} onToggle={() => setCampaignsOpen((open) => !open)} />
        <SidebarDropdown label={ui("Recognition & awards")} icon={Award} items={recognitionLinks} open={recognitionOpen} active={recognitionSectionActive} onToggle={() => setRecognitionOpen((open) => !open)} />
        {broadcastLinks.map((item) => <SidebarLink key={item.to} item={item} />)}
        {reportingLinks.length > 0 && <p className="px-3 pb-1 pt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{ui("Audit")}</p>}
        {reportingLinks.map((item) => <SidebarLink key={item.to} item={item} />)}
      </nav>
      <div className="shrink-0 border-t p-4 space-y-3">
        {canSee({ capability: "documentation.view" } as SidebarItem) && <NavLink
          to="/document"
          className={({ isActive }) => cn(
            "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
            isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
          )}
        >
          <BookOpen className="h-4 w-4 shrink-0" />
          <span>{ui("Documentation")}</span>
        </NavLink>}
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">{t("settings.language")}</label>
          <Select value={i18n.language} onValueChange={(locale) => { void handleLocaleChange(locale); }}>
            <SelectTrigger
              className="w-full h-8 text-xs"
              disabled={localeSaving}
              data-help={i18n.language.startsWith("vi")
                ? "Chọn ngôn ngữ hiển thị của giao diện Admin và ngôn ngữ dùng cho các thông báo Admin trong tương lai."
                : "Choose the language for the Admin interface and future Admin notifications."}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="vi-VN">{t("settings.languages.vietnamese")}</SelectItem>
              <SelectItem value="en-US">{t("settings.languages.english")}</SelectItem>
            </SelectContent>
          </Select>
          {localeSaveFailed && <p role="alert" className="text-xs text-destructive">{t("settings.languageSaveFailed", { defaultValue: "Could not save the language preference. The previous language was kept." })}</p>}
        </div>
        {authenticated && (admin.data?.name || admin.data?.email) && (
          <div aria-label={ui("Signed-in user")} className="flex min-w-0 items-center gap-3 px-3 py-1">
            <UserRound aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium" title={admin.data.name || admin.data.email}>{admin.data.name?.trim() || admin.data.email}</p>
              {admin.data.email && <p className="truncate text-xs text-muted-foreground" title={admin.data.email}>{admin.data.email}</p>}
            </div>
          </div>
        )}
        {authenticated && (
          <Button
            variant="ghost"
            className="w-full justify-start gap-3 px-3 text-sm text-muted-foreground hover:text-accent-foreground"
            onClick={() => {
              void adminLogout();
            }}
          >
            <LogOut className="h-4 w-4" />
            {t("navigation.signOut")}
          </Button>
        )}
      </div>
      <Separator />
    </aside>
  );
}
