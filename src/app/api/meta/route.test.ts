import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { readSeedFiles } from "@/server/db/seedFiles";
import { metaResponseSchema, type Meta } from "@/shared/api";
import { errorBodySchema } from "@/shared/errors";

const seed = readSeedFiles(join(process.cwd(), "data/seed"));

const fakeMeta = (): Meta => ({
  dataVersion: 1,
  talents: seed.talents.map((t) => ({
    id: t.id,
    name: t.name,
    type: t.type,
    divisionId: t.divisionId,
    isExternal: t.isExternal,
    reach: t.reach,
  })),
  projects: seed.projects.map((p) => ({
    id: p.id,
    title: p.title,
    type: p.type,
    parentId: p.parentId,
  })),
  brands: seed.brands.map((b) => ({ id: b.id, name: b.name, categoryId: b.categoryId })),
  divisions: seed.divisions,
  genres: seed.genres,
  skills: seed.skills,
  brandCategories: seed.brandCategories,
  audienceSegments: seed.audienceSegments,
  pendingProposalCount: 0,
});

const readMetaMock = vi.fn<() => Promise<Meta>>();

vi.mock("@/server/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/server/db/activeData", () => ({ readMeta: () => readMetaMock() }));

import { GET } from "./route";

describe("GET /api/meta", () => {
  it("returns metadata matching the api.md schema", async () => {
    readMetaMock.mockResolvedValueOnce(fakeMeta());
    const response = await GET();
    expect(response.status).toBe(200);
    const body = await response.json();
    const parsed = metaResponseSchema.safeParse(body);
    expect(parsed.success).toBe(true);
    expect(body.talents).toHaveLength(seed.talents.length);
    expect(body.divisions.map((d: { id: string }) => d.id)).toEqual([
      "div_global_records",
      "div_global_talent_united",
      "div_externi",
    ]);
  });

  it("returns 500 internal with the standard error shape when the Store fails", async () => {
    readMetaMock.mockRejectedValueOnce(new Error("DB offline"));
    const response = await GET();
    expect(response.status).toBe(500);
    const body = await response.json();
    expect(errorBodySchema.parse(body).error.code).toBe("internal");
  });
});
