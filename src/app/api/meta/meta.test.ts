import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { testData } from "@/engine/testData";
import { readSeedFiles } from "@/server/db/seedFiles";
import { metaSchema } from "@/shared/api";
import { buildMeta } from "./meta";

// GET /api/meta without the Store: the real Dataset in, the answer out.

const data = readSeedFiles(join(process.cwd(), "data", "seed"));
const meta = buildMeta({ data, dataVersion: 4, pendingProposalCount: 2 });

describe("GET /api/meta", () => {
  it("has the shape of api.md and nothing else", () => {
    expect(metaSchema.safeParse(meta).success).toBe(true);
    expect(Object.keys(meta)).toEqual([
      "dataVersion",
      "talents",
      "projects",
      "brands",
      "divisions",
      "genres",
      "skills",
      "brandCategories",
      "audienceSegments",
      "pendingProposalCount",
    ]);
  });

  it("gives the Data Version and the number of pending Proposals it was handed", () => {
    expect([meta.dataVersion, meta.pendingProposalCount]).toEqual([4, 2]);
  });

  it("lists every Talent, Project and Brand with only the fields the selects and Globe need", () => {
    expect([meta.talents.length, meta.projects.length, meta.brands.length]).toEqual([118, 354, 0]);
    expect(meta.talents.find((t) => t.id === "tal_codin_maticiuc")).toEqual({
      id: "tal_codin_maticiuc",
      name: "Codin Maticiuc",
      type: data.talents.find((t) => t.id === "tal_codin_maticiuc")?.type,
      divisionId: "div_externi",
      isExternal: true,
      reach: data.talents.find((t) => t.id === "tal_codin_maticiuc")?.reach ?? null,
    });
    expect(Object.keys(meta.projects[0])).toEqual(["id", "title", "type", "parentId", "brandId", "talentIds"]);
    const withBrand = buildMeta({
      data: testData({
        talents: [{ id: "tal_a" }],
        brands: [{ id: "brd_a", categoryId: "cat_a" }],
        projects: [{ id: "prj_a", type: "brand_campaign", brandId: "brd_a", talents: [["tal_a", "featured"]] }],
      }),
      dataVersion: 1,
      pendingProposalCount: 0,
    });
    expect(Object.keys(withBrand.brands[0])).toEqual(["id", "name", "categoryId"]);
  });

  it("shows exactly the Project links in the current snapshot", () => {
    for (const project of meta.projects) {
      expect(project.brandId).toBe(data.projects.find((p) => p.id === project.id)?.brandId);
      expect(project.talentIds).toEqual(data.projectTalents.filter((p) => p.projectId === project.id).map((p) => p.talentId));
    }
  });

  it("gives the Divisions by id with the externals last, in whatever order the Store has them", () => {
    const order = ["div_global_records", "div_global_talent_united", "div_externi"];
    expect(meta.divisions.map((d) => d.id)).toEqual(order);
    const shuffled = { ...data, divisions: [...data.divisions].reverse() };
    const again = buildMeta({ data: shuffled, dataVersion: 1, pendingProposalCount: 0 });
    expect(again.divisions.map((d) => d.id)).toEqual(order);
    expect(meta.audienceSegments).toEqual(data.audienceSegments);
  });
});
