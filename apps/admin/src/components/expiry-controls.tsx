import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { configuredProgramId, fetchApi } from "@/lib/api-client";
import { createUuid } from "@/lib/random-uuid";
import { runExpiryPages, type ExpiryPage } from "@/lib/resumable-expiry";
import { ui } from "@/lib/ui-text";
import { formatCompanyDateTime } from "@/lib/company-time";

interface Run { id: string; force: boolean; createdAt: string; completedAt: string | null; resumable: boolean; expiredPoints: number; restoredPoints: number }
export function ExpiryControls({ pointTypeId }: { pointTypeId: string }) {
  const client = useQueryClient();
  const [page, setPage] = useState(1), [selected, setSelected] = useState(""), [notice, setNotice] = useState("");
  const runs = useQuery({ queryKey: ["expiry-runs", pointTypeId, page], queryFn: () => fetchApi<{ items: Run[]; total: number }>(`/admin/credits/expiry-runs?pointTypeId=${encodeURIComponent(pointTypeId)}&page=${page}&pageSize=10`) });
  const selectedRun = runs.data?.items.find((run) => run.id === selected) ?? runs.data?.items[0];
  const refresh = async () => {
    await Promise.all([client.invalidateQueries({ queryKey: ["expiry-runs"] }), client.invalidateQueries({ queryKey: ["point-types"] }), client.invalidateQueries({ queryKey: ["credits"] })]);
  };
  const expire = useMutation({
    mutationFn: ({ force, runId }: { force: boolean; runId?: string }) => runExpiryPages({
      storage: window.localStorage, storageKey: `expiry-operation:${configuredProgramId()}:${pointTypeId}:${force}`, createKey: createUuid, runId,
      send: (pending) => fetchApi<ExpiryPage>("/admin/credits/expire", { method: "POST", body: JSON.stringify({ pointTypeId, force, paged: true, ...pending }) }),
      progress: (points) => setNotice(`${points} ${ui("points processed in this attempt")}`),
    }),
    onSuccess: async (result) => { setSelected(result.runId); setPage(1); setNotice(ui("Expiry run completed. Select a run below to restore it.")); await refresh(); },
    onError: async (error: Error) => { setNotice(`${error.message} ${ui("Progress is saved. Retry to continue the same run.")}`); await refresh(); },
  });
  const reset = useMutation({
    mutationFn: async (runId: string) => {
      let restored = 0, afterId: string | undefined;
      do {
        const result = await fetchApi<{ restored: number; nextCursor: string | null }>("/admin/credits/expire/reset", { method: "POST", body: JSON.stringify({ pointTypeId, runId, afterId, paged: true }) });
        restored += result.restored; afterId = result.nextCursor ?? undefined;
        setNotice(`${restored} ${ui("expired point(s) restored.")}`);
      } while (afterId);
      return restored;
    },
    onSuccess: async (restored) => { setNotice(`${restored} ${ui("expired point(s) restored.")}`); await refresh(); },
    onError: async (error: Error) => { setNotice(error.message); await refresh(); },
  });
  const busy = expire.isPending || reset.isPending;
  return <div className="w-full space-y-2 rounded-md border p-3">
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="outline" disabled={busy} onClick={() => expire.mutate({ force: false })}>{ui("Run expiry")}</Button>
      <Button size="sm" variant="destructive" disabled={busy} onClick={() => { if (window.confirm(ui("Force-expire remaining points now? Progress is saved and can be resumed."))) expire.mutate({ force: true }); }}>{ui("Force expire")}</Button>
    </div>
    {notice && <p role="status" className="text-sm">{notice}</p>}
    {runs.isError && <p role="alert" className="text-sm">{runs.error.message}</p>}
    <label className="block text-sm">{ui("Expiry run history")}
      <select className="mt-1 w-full rounded-md border bg-background p-2" value={selectedRun?.id ?? ""} disabled={busy} onChange={(event) => setSelected(event.target.value)}>
        {!runs.data?.items.length && <option value="">{ui("No expiry runs")}</option>}
        {runs.data?.items.map((run) => <option key={run.id} value={run.id}>{formatCompanyDateTime(run.createdAt, undefined, true)} · {run.force ? ui("Force expire") : ui("Run expiry")} · {run.expiredPoints} / {run.restoredPoints} · {run.completedAt ? ui("Completed") : ui("In progress")} · {run.id.slice(0, 8)}</option>)}
      </select>
    </label>
    <p className="text-xs text-muted-foreground">{ui("History shows expired points / restored points. Select an older run to restore its remaining points.")}</p>
    <div className="flex flex-wrap gap-2">
      {selectedRun?.resumable && !selectedRun.completedAt && <Button size="sm" disabled={busy} onClick={() => expire.mutate({ force: selectedRun.force, runId: selectedRun.id })}>{ui("Resume expiry")}</Button>}
      <Button size="sm" variant="outline" disabled={busy || !selectedRun || selectedRun.expiredPoints <= selectedRun.restoredPoints} onClick={() => { if (selectedRun && window.confirm(ui("Restore the selected expiry run?"))) reset.mutate(selectedRun.id); }}>{ui("Reset selected run")}</Button>
      <Button size="sm" variant="ghost" disabled={busy || page <= 1} onClick={() => { setPage(page - 1); setSelected(""); }}>{ui("Previous")}</Button>
      <span className="self-center text-xs">{page}</span>
      <Button size="sm" variant="ghost" disabled={busy || page * 10 >= (runs.data?.total ?? 0)} onClick={() => { setPage(page + 1); setSelected(""); }}>{ui("Next")}</Button>
    </div>
  </div>;
}
