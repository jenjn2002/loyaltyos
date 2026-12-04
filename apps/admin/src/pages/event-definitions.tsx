import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fetchApi } from "@/lib/api-client";
import { useAdminPermissions } from "@/lib/admin-permissions";
import { memberFieldLabel, ui } from "@/lib/ui-text";

interface Automation {
  mode: string;
  timezone: string;
  dateField: string;
  offsetDays: number;
  date?: string;
  monthDay?: string;
  leapDayPolicy: string;
}

interface Definition {
  id: string;
  key: string;
  name: string;
  description: string | null;
  isActive: boolean;
  automation: Automation;
  createdBy?: { id: string; name: string; email: string | null } | null;
}

interface MemberField {
  key: string;
  label: string;
  type: string;
  isActive: boolean;
}

const modes = {
  MEMBER_CHECK_IN: "Member check-in",
  ONBOARDING: "Onboarding",
  MEMBER_DATE_ANNUAL: "Annual member date",
  ANNUAL_DATE: "Fixed annual date",
  ONCE: "One-time date",
};

const defaults = (): Automation => ({
  mode: "ONBOARDING",
  timezone: "Asia/Ho_Chi_Minh",
  dateField: "joinedAt",
  offsetDays: 0,
  leapDayPolicy: "FEB_28",
});

const selectClass = "h-10 w-full rounded-md border bg-background px-3 text-sm";
const annualMemberModes = ["MEMBER_DATE_ANNUAL", "ANNIVERSARY"];
const annualMonthDays = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function preview(automation: Automation, fields: MemberField[], locale: string): string {
  if (automation.mode === "EXTERNAL") {
    return ui("An integration can send this event to the Events API. The event name alone does not issue points.");
  }
  if (automation.mode === "MANUAL") {
    return ui("This legacy trigger is no longer supported. Choose a scheduled occasion instead.");
  }
  if (automation.mode === "MEMBER_CHECK_IN") {
    return ui("Members can check in once per local day. The selected event grants points and records the activity on their calendar.");
  }
  if (automation.mode === "ONBOARDING") {
    return ui("The scheduler checks the selected member date and delay automatically each day.");
  }
  if (annualMemberModes.includes(automation.mode)) {
    const field = automation.dateField === "joinedAt"
      ? ui("Joined date")
      : (() => {
        const field = fields.find((item) => `metadata.${item.key}` === automation.dateField);
        return field ? memberFieldLabel(field) : automation.dateField;
      })();
    return `${ui("The scheduler checks this member date every day")}: ${field}.`;
  }
  if (automation.mode === "ANNUAL_DATE") {
    const [month, day] = (automation.monthDay ?? "").split("-").map(Number);
    const formatted = month && day && day <= (annualMonthDays[month - 1] ?? 0)
      ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2000, month - 1, day)))
      : "—";
    return `${ui("The scheduler checks this fixed date every year")}: ${formatted}.`;
  }
  return `${ui("The scheduler checks this one-time date")}: ${automation.date ?? "—"}.`;
}

interface SchedulePickerProps { embedded?: boolean; selectedKey?: string; onSelect?: (key: string) => void }
export function EventDefinitionsPage({ embedded = false, selectedKey, onSelect }: SchedulePickerProps = {}): JSX.Element {
  const permissions = useAdminPermissions();
  const { i18n } = useTranslation();
  const canManage = permissions.can("event.manage");
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [automation, setAutomation] = useState<Automation>(defaults);
  const [notice, setNotice] = useState<string | null>(null);
  const [eventStatusTab, setEventStatusTab] = useState("active");

  const definitions = useQuery({
    queryKey: ["event-definitions"],
    queryFn: () => fetchApi<Definition[]>("/admin/event-definitions"),
  });
  const fields = useQuery({
    queryKey: ["member-fields", "occasions"],
    queryFn: () => fetchApi<MemberField[]>("/admin/member-fields"),
    enabled: canManage && (permissions.can("member.view") || permissions.can("member.manage")),
  });
  const activeDateFields = (fields.data ?? []).filter((field) => field.type === "DATE" && field.isActive);
  const set = (patch: Partial<Automation>) => setAutomation((current) => ({ ...current, ...patch }));
  const reset = () => {
    setEditing(null);
    setName("");
    setDescription("");
    setAutomation(defaults());
  };

  const save = useMutation({
    mutationFn: () => fetchApi<Definition>(`/admin/event-definitions${editing ? `/${editing}` : ""}`, {
      method: editing ? "PATCH" : "POST",
      body: JSON.stringify({
        name: name.trim(),
        description: description.trim() || undefined,
        automation: { ...automation, timezone: "Asia/Ho_Chi_Minh" },
      }),
    }),
    onSuccess: async (saved) => {
      reset();
      setNotice(ui("Event saved."));
      await queryClient.invalidateQueries({ queryKey: ["event-definitions"] });
      await queryClient.invalidateQueries({ queryKey: ["event-definitions", "campaign-builder"] });
      if (saved.isActive && !["MANUAL", "EXTERNAL"].includes(saved.automation.mode)) onSelect?.(saved.key);
    },
    onError: (error: Error) => setNotice(error.message),
  });

  const toggle = useMutation({
    mutationFn: (definition: Definition) => fetchApi(`/admin/event-definitions/${definition.id}`, {
      method: "PATCH",
      body: JSON.stringify({ isActive: !definition.isActive }),
    }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["event-definitions"] }),
    onError: (error: Error) => setNotice(error.message),
  });

  const dateFieldRequired = annualMemberModes.includes(automation.mode) && automation.dateField !== "joinedAt";
  const [annualMonth = "", annualDay = ""] = (automation.monthDay ?? "").split("-");
  const dayCount = annualMonthDays[Number(annualMonth) - 1] ?? 31;
  const validAnnualDate = /^\d{2}-\d{2}$/.test(automation.monthDay ?? "") && Number(annualMonth) >= 1 && Number(annualMonth) <= 12 && Number(annualDay) >= 1 && Number(annualDay) <= dayCount;
  const missingAnnualDate = automation.mode === "ANNUAL_DATE" && !validAnnualDate;
  const canSave = Boolean(name.trim() && (!dateFieldRequired || automation.dateField) && !missingAnnualDate);
  const activeDefinitions = (definitions.data ?? []).filter((definition) => definition.isActive);
  const inactiveDefinitions = (definitions.data ?? []).filter((definition) => !definition.isActive);

  const renderDefinition = (definition: Definition): JSX.Element => (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3" key={definition.id}>
      <div>
        <p>{definition.name} <code className="text-xs">{definition.key}</code></p>
        <p className="text-sm text-muted-foreground">
          {ui(modes[definition.automation.mode as keyof typeof modes] ?? "External event")} · {ui(definition.isActive ? "Active" : "Inactive")}
        </p>
        <p className="text-xs text-muted-foreground">{ui("Created by")}: {definition.createdBy ? `${definition.createdBy.name}${definition.createdBy.email ? ` · ${definition.createdBy.email}` : ""}` : ui("System / legacy")}</p>
      </div>
      <div className="flex flex-wrap gap-2">
      {onSelect && definition.isActive && !["MANUAL", "EXTERNAL"].includes(definition.automation.mode) && <Button type="button" variant={selectedKey === definition.key ? "default" : "outline"} aria-pressed={selectedKey === definition.key} onClick={()=>onSelect(selectedKey === definition.key ? "" : definition.key)}>{ui(selectedKey === definition.key ? "Unselect schedule" : "Use this schedule")}</Button>}
      {canManage && <>
        <Button variant="outline" onClick={() => { setEditing(definition.id); setName(definition.name); setDescription(definition.description ?? ""); setAutomation({ ...defaults(), ...definition.automation, mode: definition.automation.mode === "ANNIVERSARY" ? "MEMBER_DATE_ANNUAL" : definition.automation.mode }); }}>{ui("Edit")}</Button>
        <Button variant="outline" disabled={toggle.isPending} onClick={() => toggle.mutate(definition)}>{ui(definition.isActive ? "Deactivate" : "Activate")}</Button>
      </>}
      </div>
    </div>
  );

  return (
    <div className="space-y-6 pb-10">
      <div>
        {embedded ? <h3 className="text-lg font-semibold">{ui("Trigger schedules")}</h3> : <h1 className="text-3xl font-bold">{ui("Trigger schedules")}</h1>}
        <p className="mt-1 max-w-4xl text-sm text-muted-foreground">
          {ui(embedded ? "Choose a schedule for this Event, or create one below. Configure its credit award in the next step." : "Manage schedules used by Events. Company dates use Vietnam time (UTC+7).")}
        </p>
      </div>
      {onSelect && selectedKey && <p className="rounded-md border bg-muted/30 p-3 text-sm">{ui("Selected schedule")}: {definitions.data?.find((definition)=>definition.key===selectedKey)?.name ?? selectedKey}</p>}
      {(notice || definitions.error) && <p role="status" className="rounded-md border p-3">{notice || definitions.error?.message}</p>}

      {canManage && <details open={Boolean(editing)} className="rounded-md border p-3"><summary className="cursor-pointer font-medium">{ui(editing ? "Edit schedule" : "Create schedule")}</summary><Card className="mt-3">
        <CardHeader>
          <CardTitle>{ui(editing ? "Edit event" : "Create event definition")}</CardTitle>
          <CardDescription>{ui("Choose a schedule or member action. February 29 runs on February 28 in non-leap years.")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="event-name">{ui("Display name")}</Label>
              <Input id="event-name" value={name} onChange={(event) => setName(event.target.value)} placeholder={ui("Birthday")} />
            </div>
            <div>
              <Label htmlFor="occasion-mode">{ui("How does this event occur?")}</Label>
              <select id="occasion-mode" className={selectClass} value={automation.mode} onChange={(event) => set({ mode: event.target.value })}>
                {Object.entries(modes).map(([value, label]) => <option key={value} value={value}>{ui(label)}</option>)}
              </select>
            </div>
            <p className="text-xs text-muted-foreground md:col-span-2">{ui("Vietnam time (UTC+7)")}</p>
            {(annualMemberModes.includes(automation.mode) || automation.mode === "ONBOARDING") && (
              <div>
                <Label htmlFor="occasion-field">{ui("Member date field")}</Label>
                <select id="occasion-field" className={selectClass} value={automation.dateField} onChange={(event) => set({ dateField: event.target.value })}>
                  <option value="joinedAt">{ui("Joined date")}</option>
                  {activeDateFields.map((field) => <option key={field.key} value={`metadata.${field.key}`}>{memberFieldLabel(field)}</option>)}
                </select>
                {!activeDateFields.length && <p className="mt-1 text-xs text-muted-foreground">{ui("Create a DATE member field first for birthday or another personal date.")}</p>}
              </div>
            )}
            {automation.mode === "ONBOARDING" && (
              <div>
                <Label htmlFor="occasion-offset">{ui("Days after starting")}</Label>
                <Input id="occasion-offset" type="number" min={0} value={automation.offsetDays} onChange={(event) => set({ offsetDays: Number(event.target.value) })} />
              </div>
            )}
            {automation.mode === "ANNUAL_DATE" && (
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">{ui("Annual day and month")}</legend>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="occasion-annual-day">{ui("Day")}</Label>
                    <select id="occasion-annual-day" className={selectClass} value={annualDay} onChange={event => set({ monthDay: `${annualMonth}-${event.target.value}` })}>
                      <option value="">{ui("Choose a day")}</option>
                      {Array.from({ length: dayCount }, (_, index) => index + 1).map(day => <option key={day} value={String(day).padStart(2, "0")}>{day}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="occasion-annual-month">{ui("Month")}</Label>
                    <select id="occasion-annual-month" className={selectClass} value={annualMonth} onChange={event => {
                      const month = event.target.value;
                      const day = Number(annualDay) > (annualMonthDays[Number(month) - 1] ?? 31) ? "" : annualDay;
                      set({ monthDay: `${month}-${day}` });
                    }}>
                      <option value="">{ui("Choose a month")}</option>
                      {annualMonthDays.map((_, index) => <option key={index} value={String(index + 1).padStart(2, "0")}>{new Intl.DateTimeFormat(i18n.language, { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2000, index, 1)))}</option>)}
                    </select>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">{ui("Repeats every year on this day and month. No year is needed.")}</p>
              </fieldset>
            )}
            {automation.mode === "ONCE" && (
              <div>
                <Label htmlFor="occasion-date">{ui("Event date")}</Label>
                <Input id="occasion-date" type="date" value={automation.date ?? ""} onChange={(event) => set({ date: event.target.value })} />
              </div>
            )}

          </div>

          <div className="rounded-md border bg-muted/30 p-3 text-sm">
            <p className="font-medium">{ui("Schedule preview")}</p>
            <p className="mt-1 text-muted-foreground">{preview(automation, activeDateFields, i18n.language)}</p>
          </div>

          {permissions.can("member.manage") && annualMemberModes.includes(automation.mode) && !activeDateFields.length && (
            <Button type="button" variant="link" className="h-auto p-0" onClick={() => navigate("/member-fields")}>
              {ui("Open member fields")}
            </Button>
          )}
          <Label htmlFor="event-description">{ui("Description")}</Label>
          <Textarea id="event-description" value={description} onChange={(event) => setDescription(event.target.value)} />
          <div className="flex gap-2">
            <Button disabled={save.isPending || !canSave} disabledReason={ui(save.isPending ? "Saving…" : !name.trim() ? "Enter an event name to continue." : missingAnnualDate ? "Choose a valid day and month to continue." : "Choose the member date field to continue.")} onClick={() => save.mutate()}>{ui("Save event")}</Button>
            {editing && <Button variant="outline" onClick={reset}>{ui("Cancel")}</Button>}
          </div>
        </CardContent>
      </Card></details>}

      {definitions.isLoading && <Card><CardContent className="pt-6"><p>{ui("Loading...")}</p></CardContent></Card>}
      {!definitions.isLoading && (
        <Tabs value={eventStatusTab} onValueChange={setEventStatusTab} className="space-y-4">
          <TabsList className="grid w-full max-w-xl grid-cols-2">
            <TabsTrigger value="active">
              {ui("Active events")} <span className="ml-1 text-xs text-muted-foreground">({activeDefinitions.length})</span>
            </TabsTrigger>
            <TabsTrigger value="inactive">
              {ui("Inactive events")} <span className="ml-1 text-xs text-muted-foreground">({inactiveDefinitions.length})</span>
            </TabsTrigger>
          </TabsList>
          <TabsContent value="active">
            <Card>
              <CardHeader>
                <CardTitle>{ui("Active events")}</CardTitle>
                <CardDescription>{ui("Schedules available for event triggers and automation.")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {activeDefinitions.length > 0 ? activeDefinitions.map(renderDefinition) : <p className="text-sm text-muted-foreground">{ui("No active events configured.")}</p>}
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="inactive">
            <Card>
              <CardHeader>
                <CardTitle>{ui("Inactive events")}</CardTitle>
                <CardDescription>{ui("Inactive schedules remain available for review but cannot trigger events.")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {inactiveDefinitions.length > 0 ? inactiveDefinitions.map(renderDefinition) : <p className="text-sm text-muted-foreground">{ui("No inactive events.")}</p>}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
