import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { MetaContent } from "@/server/db/readMeta";
import { readSeedFiles } from "@/server/db/seedFiles";
import { metaSchema } from "@/shared/api";
import { errorBodySchema } from "@/shared/errors";

const seed = readSeedFiles(join(process.cwd(), "data/seed"));
const readMetaMock = vi.fn<() => Promise<MetaContent>>();

vi.mock("@/server/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/server/db/readMeta", () => ({ readMeta: () => readMetaMock() }));

import { GET } from "./route";

describe("GET /api/meta route", () => {
  it("returns metadata matching the api.md schema", async () => {
    readMetaMock.mockResolvedValueOnce({ data: seed, dataVersion: 1, pendingProposalCount: 0 });
    const response = await GET();
    expect(response.status).toBe(200);
    const body = await response.json();
    const parsed = metaSchema.safeParse(body);
    expect(parsed.success).toBe(true);
    expect(body.talents).toHaveLength(seed.talents.length);
    expect(body.divisions.map((d: { id: string }) => d.id)).toEqual([
      "div_global_records",
      "div_global_talent_united",
      "div_externi",
    ]);
  });

  it("reads a new Data Version on the next visit without caching the previous response", async () => {
    for (const dataVersion of [1, 2]) {
      readMetaMock.mockResolvedValueOnce({ data: seed, dataVersion, pendingProposalCount: 0 });
      const response = await GET();
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect((await response.json()).dataVersion).toBe(dataVersion);
    }
  });

  it("returns 500 internal with the standard error shape when the Store fails", async () => {
    readMetaMock.mockRejectedValueOnce(new Error("DB offline"));
    const response = await GET();
    expect(response.status).toBe(500);
    const body = await response.json();
    expect(errorBodySchema.parse(body).error.code).toBe("internal");
  });
});
