import { describe, expect, it, vi } from "vitest";
vi.mock("../db.js", () => ({ prisma: {} }));
import { buildApp } from "../app.js";

describe("retired features are not registered in the deployed application", () => {
  it("keeps projects and approval workflows out of the live API", async () => {
    const app = await buildApp({ logger: false });
    try {
      await app.ready();
      for (const [method, url] of [
        ["GET", "/api/v1/admin/projects"], ["POST", "/api/v1/admin/projects"],
        ["GET", "/api/v1/members/me/projects"], ["POST", "/api/v1/members/me/projects/id/respond"],
        ["GET", "/api/v1/admin/approvals/inbox"], ["POST", "/api/v1/admin/approvals/id/approve"],
        ["POST", "/api/v1/admin/approvals/id/reject"], ["GET", "/api/v1/admin/workflows"],
      ] as const) expect(app.hasRoute({ method, url }), `${method} ${url}`).toBe(false);
    } finally { await app.close(); }
  });
});
