import { describe, expect, it } from "vitest";
import { runExpiryPages } from "../../../admin/src/lib/resumable-expiry.js";
import { loadPendingBulk, runBulkSeedPages, type BulkSeedResult } from "../../../admin/src/lib/resumable-bulk.js";
function storage() { const map = new Map<string, string>(); return { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => { map.set(key, value); }, removeItem: (key: string) => { map.delete(key); } }; }
describe("saved credit operations", () => {
  it("retains the first expiry request key when a committed response is lost", async () => {
    const saved = storage(); let committedKey: string | undefined;
    const options = { storage: saved, storageKey: "expiry", createKey: () => "original-key", progress: () => {} };
    await expect(runExpiryPages({ ...options, send: async (pending) => { committedKey = pending.requestKey; throw new Error("Lost first response"); } })).rejects.toThrow();
    const result = await runExpiryPages({ ...options, createKey: () => "must-not-be-used", send: async (pending) => { expect(pending.requestKey).toBe(committedKey); return { expired: 1, expiredPoints: 1, runId: "same-run", hasMore: false }; } });
    expect(result.runId).toBe("same-run"); expect(saved.getItem("expiry")).toBeNull();
  });
  it("resumes after a later expiry page fails, including after component recreation", async () => {
    const saved = storage(); let calls = 0;
    const options = { storage: saved, storageKey: "expiry", createKey: () => "key", progress: () => {} };
    await expect(runExpiryPages({ ...options, send: async () => { if (++calls === 2) throw new Error("Offline"); return { expired: 100, expiredPoints: 100, runId: "saved-run", hasMore: true }; } })).rejects.toThrow();
    await runExpiryPages({ ...options, send: async (pending) => { expect(pending.runId).toBe("saved-run"); return { expired: 1, expiredPoints: 1, runId: "saved-run", hasMore: false }; } });
  });
  it("resumes Bulk Seed with original recipients and key when its first response is lost", async () => {
    const saved = storage(), input = { memberIds: ["one"], pointTypeId: "P", amount: 10, reason: "Original reason" };
    const options = { storage: saved, storageKey: "bulk", input, createKey: () => "saved-key", pending: () => {}, progress: () => {} };
    await expect(runBulkSeedPages({ ...options, send: async () => { throw new Error("Lost first response"); } })).rejects.toThrow();
    expect(loadPendingBulk(saved, "bulk")?.input).toEqual(input);
    const result: BulkSeedResult = { id: "batch", count: 1, successRows: 1, failedRows: 0, totalRows: 1, hasMore: false, report: [] };
    await runBulkSeedPages({ ...options, input: { ...input, amount: 999, memberIds: ["changed"] }, send: async (key, body) => { expect(key).toBe("saved-key"); expect(body).toEqual(input); return result; } });
    expect(loadPendingBulk(saved, "bulk")).toBeNull();
  });
  it("resumes later Bulk Seed pages by saved batch ID", async () => {
    const saved = storage(); let calls = 0;
    const options = { storage: saved, storageKey: "bulk", input: { memberIds: ["one", "two"], pointTypeId: "P", amount: 10, reason: "Batch reason" }, createKey: () => "key", pending: () => {}, progress: () => {} };
    const page: BulkSeedResult = { id: "batch", count: 1, successRows: 1, failedRows: 0, totalRows: 2, hasMore: true, report: [] };
    await expect(runBulkSeedPages({ ...options, send: async () => { if (++calls === 2) throw new Error("Offline"); return page; } })).rejects.toThrow();
    await runBulkSeedPages({ ...options, send: async (_key, body) => { expect(body).toEqual({ batchId: "batch" }); return { ...page, count: 2, hasMore: false }; } });
  });
});
