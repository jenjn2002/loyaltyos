export interface ExpiryPage { expired: number; expiredPoints: number; runId: string; hasMore: boolean }
interface PendingExpiry { requestKey: string; runId?: string }
export async function runExpiryPages(options: {
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  storageKey: string; createKey: () => string; runId?: string;
  send: (pending: PendingExpiry) => Promise<ExpiryPage>;
  progress: (points: number) => void;
}) {
  let pending: PendingExpiry | undefined;
  try { pending = JSON.parse(options.storage.getItem(options.storageKey) ?? "null") as PendingExpiry | undefined; } catch { /* Start a fresh operation if storage is unavailable/corrupt. */ }
  if (!pending?.requestKey || (options.runId && options.runId !== pending.runId)) pending = { requestKey: options.createKey(), runId: options.runId };
  const save = () => { try { options.storage.setItem(options.storageKey, JSON.stringify(pending)); } catch { /* In-memory state still supports retry within this attempt. */ } };
  save(); // Persist before sending: the first response itself can be lost.
  let expiredPoints = 0;
  let page: ExpiryPage;
  do {
    page = await options.send(pending);
    pending.runId = page.runId; save();
    expiredPoints += page.expiredPoints; options.progress(expiredPoints);
  } while (page.hasMore);
  try { options.storage.removeItem(options.storageKey); } catch { /* Completed server runs replay safely. */ }
  return { runId: page.runId, expiredPoints };
}
