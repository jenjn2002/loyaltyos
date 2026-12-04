import { NavLink, Navigate, useLocation } from "react-router-dom";
import { useAdminPermissions } from "@/lib/admin-permissions";
import { ui } from "@/lib/ui-text";
import { RewardsRedemptionsPage } from "./rewards-redemptions";
import { RewardsListPage } from "./rewards-list";

const SECTIONS = [
  { to: "/rewards", label: "Reward catalog", capability: "reward.view" },
  { to: "/rewards/redemptions", label: "Redemption history", capability: "reward.view" },
];

export function RewardsHubPage(): JSX.Element {
  const permissions = useAdminPermissions();
  const { pathname } = useLocation();
  const sections = SECTIONS.filter((section) => permissions.can(section.capability));
  if (permissions.isPending) return <p role="status">{ui("Loading…")}</p>;
  const selected = SECTIONS.find((section)=>section.to===pathname) ?? SECTIONS[0]!;
  if (!permissions.can(selected.capability)) return sections[0]
    ? <Navigate to={sections[0].to} replace />
    : <p role="alert">{ui("You do not have permission to view this page.")}</p>;

  return <div className="space-y-5">
    <nav aria-label={ui("Rewards sections")} className="flex flex-wrap gap-2 border-b pb-3">
      {sections.map((section)=><NavLink end key={section.to} to={section.to} className={({isActive})=>`rounded-md px-4 py-2 text-sm font-medium ${isActive?"bg-primary text-primary-foreground":"border hover:bg-accent"}`}>{ui(section.label)}</NavLink>)}
    </nav>
    {selected.to==="/rewards/redemptions" ? <RewardsRedemptionsPage allRewards /> : <RewardsListPage />}
  </div>;
}
