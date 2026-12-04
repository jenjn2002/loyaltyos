import { useAdminPermissions } from "@/lib/admin-permissions";
import { ui } from "@/lib/ui-text";
import { CampaignsListPage } from "./campaigns-list";
import { EventDefinitionsPage } from "./event-definitions";

export function EventsPage(): JSX.Element {
  const permissions = useAdminPermissions();
  const canViewEvents = permissions.can("campaign.view");
  const canViewSchedules = permissions.can("event.view") || permissions.can("event.manage");
  return <div className="space-y-6">
    {canViewEvents && <CampaignsListPage />}
    {canViewSchedules && <details open={!canViewEvents} className="rounded-md border p-4">
      <summary className="cursor-pointer font-medium">{ui("Trigger schedules")}</summary>
      <div className="mt-4"><EventDefinitionsPage embedded /></div>
    </details>}
  </div>;
}
