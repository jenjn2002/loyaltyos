import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

import { useAdminPermissions } from "@/lib/admin-permissions";
import { ui } from "@/lib/ui-text";
import type { DashboardStats } from "@/types";

interface WorkflowStep { to: string; capability: string; title: string; description: string; manage?: string; readTitle?: string }
const WORKFLOW_STEPS: WorkflowStep[] = [
  { to: "/credit-policy", capability: "point_type.view", manage: "point_type.manage", readTitle: "Review program policy", title: "Set program policy", description: "Review the credit value, giving limits and reward receipt schedule." },
  { to: "/credits/banks", capability: "bank.view", manage: "bank.manage", readTitle: "Review cycles and funding", title: "Create a cycle and fund the bank", description: "Create the company cycle first, then add its total credit budget." },
  { to: "/members", capability: "member.view", manage: "member.manage", readTitle: "Review employee accounts", title: "Prepare employee accounts", description: "Add employees or import profiles and final target balances." },
  { to: "/credits/wallets", capability: "wallet.adjust", title: "Seed employee wallets", description: "Choose employees, P-credit or R-credit, an amount and a reason. Set expiry for each P-credit batch." },
  { to: "/campaigns", capability: "campaign.view", manage: "campaign.manage", readTitle: "Review events", title: "Set up recurring events", description: "Configure recognition for employee dates or scheduled occasions." },
  { to: "/rewards", capability: "reward.view", manage: "reward.manage", readTitle: "Review The Collection", title: "Prepare The Collection", description: "Set reward prices and availability, then review redemptions." },
];

/** Guidance follows the current product flow and only links to accessible pages. */
export function DashboardActions({ banks }: { banks?: DashboardStats["pointBanks"] }): JSX.Element | null {
  const permissions = useAdminPermissions();
  const steps = WORKFLOW_STEPS.filter((step) => permissions.can(step.capability));
  const bankEmpty = permissions.can("bank.view") && banks !== undefined && banks.reduce((sum, bank) => sum + bank.unused, 0) <= 0;
  if (!steps.length) return null;

  return (
    <section aria-label={ui("Workflow guide")} className="space-y-3">
      {bankEmpty && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
        <p>{ui("The bank has no unallocated credits. Review the cycle and funding before the next Seed.")}</p>
        <Link to="/credits/banks" className="inline-flex min-h-9 items-center gap-1 font-semibold underline">{ui("Open Bank & cycles")}<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
      </div>}
      <details className="rounded-xl border bg-card p-4" open={banks?.length === 0}>
        <summary className="cursor-pointer text-sm font-semibold">{ui("Start here: setup and daily operations")}</summary>
        <p className="mt-2 text-sm text-muted-foreground">{ui("Available shortcuts in setup order. Open a step to review or manage it.")}</p>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {steps.map((step, index) => <li key={step.to}>
            <Link to={step.to} className="flex h-full gap-3 rounded-lg border p-3 hover:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold" aria-hidden="true">{index + 1}</span>
              <div><h3 className="text-sm font-medium">{ui(step.manage && !permissions.can(step.manage) ? (step.readTitle ?? step.title) : step.title)}</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">{ui(step.description)}</p></div>
              <ArrowRight className="ml-auto mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
          </li>)}
        </ol>
      </details>
    </section>
  );
}
