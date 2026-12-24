export interface BulkSeedInput { memberIds: string[]; pointTypeId: string; amount: number; reason: string; expiryDays?: number; expiresAt?: string }
export interface PendingBulkSeed { key: string; input: BulkSeedInput; batchId?: string }
export interface BulkSeedResult { id: string; count: number; successRows: number; failedRows: number; totalRows: number; hasMore: boolean; report: { memberId: string; status: string; error?: string }[] }
type SavedStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export function loadPendingBulk(storage: SavedStorage, key: string): PendingBulkSeed | null {
  try { const saved = JSON.parse(storage.getItem(key) ?? "null") as PendingBulkSeed | null; return saved?.key && Array.isArray(saved.input?.memberIds) ? saved : null; } catch { return null; }
}
export async function runBulkSeedPages(options: {
  storage: SavedStorage; storageKey: string; input: BulkSeedInput; createKey: () => string;
  send: (key: string, body: BulkSeedInput | { batchId: string }) => Promise<BulkSeedResult>;
  pending: (pending: PendingBulkSeed | null) => void; progress: (result: BulkSeedResult) => void;
}) {
  const pending = loadPendingBulk(options.storage, options.storageKey) ?? { key: options.createKey(), input: options.input };
  const save = () => { try { options.storage.setItem(options.storageKey, JSON.stringify(pending)); } catch { /* Keep the current attempt in memory. */ } options.pending(pending); };
  save();
  let result: BulkSeedResult;
  do {
    result = await options.send(pending.key, pending.batchId ? { batchId: pending.batchId } : pending.input);
    pending.batchId = result.id; save(); options.progress(result);
  } while (result.hasMore);
  try { options.storage.removeItem(options.storageKey); } catch { /* Replaying the saved batch is safe. */ }
  options.pending(null);
  return result;
}
