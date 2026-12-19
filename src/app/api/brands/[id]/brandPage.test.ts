import { describe, expect, it } from "vitest";
import { testData } from "@/engine/testData";
import type { ActiveData } from "@/shared/activeData";
import { brandPageSchema } from "@/shared/pages";
import { buildBrandPage } from "./brandPage";

// GET /api/brands/{id} (docs/01-architecture/api.md;
// docs/02-ui/screens/pages.md, Brand Page).

const STAMP = { source: "test", updatedAt: "2026-12-01T00:00:00Z" };
const data = testData({
  talents: [
    { id: "tal_selly", segments: ["seg_teens"], exclusive: [["brd_brizzo_fizz", "2026-10-01", "2027-09-30"]] },
    { id: "tal_killa_fonic", segments: ["seg_teens"], exclusive: [["brd_kolvano", "2026-09-01", "2027-08-31"]] },
    { id: "tal_inna", segments: ["seg_genz"] },
    { id: "tal_antonia", segments: ["seg_genz"] },
    { id: "tal_dracea", segments: ["seg_teens"] },
  ],
  brands: [
    { id: "brd_brizzo_fizz", categoryId: "cat_soft_drinks", segments: ["seg_teens", "seg_genz"] },
    { id: "brd_kolvano", categoryId: "cat_soft_drinks", segments: ["seg_teens"] },
  ],
  projects: [
    { id: "prj_camp_brizzo_fizz", type: "brand_campaign", brandId: "brd_brizzo_fizz", startDate: "2025-05-01", talents: [["tal_selly", "featured"]] },
    { id: "prj_camp_kolvano", type: "brand_campaign", brandId: "brd_kolvano", startDate: "2025-06-01", talents: [["tal_killa_fonic", "featured"]] },
  ],
});
const page = (id: string, from: ActiveData = data) => buildBrandPage(id, from)!;

describe("Brand page", () => {
  it("every Brand gives a page of the agreed shape, with its own fields unchanged", () => {
    for (const brand of data.brands) {
      const built = page(brand.id);
      expect(brandPageSchema.parse(built)).toEqual(built);
      expect(built).toMatchObject(brand);
    }
  });

  it("an id that is not a Brand gives no page", () => {
    expect(buildBrandPage("brd_nothing", data)).toBeNull();
    expect(buildBrandPage("tal_selly", data)).toBeNull();
  });

  it("a Brand: its category, its campaign, the people on it and its Exclusivity", () => {
    const brizzo = page("brd_brizzo_fizz");
    expect(brizzo.category).toEqual({ id: "cat_soft_drinks", nameRo: "cat_soft_drinks", nameEn: "cat_soft_drinks" });
    expect(brizzo.audienceSegments.map((s) => s.id)).toEqual(["seg_genz", "seg_teens"]);
    expect(brizzo.projects).toEqual([
      { id: "prj_camp_brizzo_fizz", title: "prj_camp_brizzo_fizz", type: "brand_campaign", startDate: "2025-05-01", endDate: null, status: "finished", ...STAMP },
    ]);
    expect(brizzo.talents).toEqual([{ id: "tal_selly", name: "tal_selly", projectCount: 1 }]);
    expect(brizzo.exclusivities).toEqual([
      { id: "exc_tal_selly_0", talent: { id: "tal_selly", name: "tal_selly" }, startDate: "2026-10-01", endDate: "2027-09-30", ...STAMP },
    ]);
  });

  it("with more records: campaigns newest first, people by count then name, Exclusivities earliest first", () => {
    const campaign = data.projects.find((p) => p.id === "prj_camp_brizzo_fizz")!;
    const more: ActiveData = {
      ...data,
      projects: [
        ...data.projects,
        { ...campaign, id: "prj_camp_b", title: "prj_camp_b", startDate: "2026-07-01", endDate: "2026-07-31" },
        { ...campaign, id: "prj_camp_a", title: "prj_camp_a", startDate: "2026-07-01", endDate: "2026-07-31" },
        { ...campaign, id: "prj_camp_old", title: "prj_camp_old", startDate: "2024-01-01", endDate: "2024-02-01" },
      ],
      projectTalents: [
        ...data.projectTalents,
        { projectId: "prj_camp_a", talentId: "tal_inna", role: "featured" },
        { projectId: "prj_camp_b", talentId: "tal_inna", role: "featured" },
        { projectId: "prj_camp_a", talentId: "tal_antonia", role: "featured" },
        { projectId: "prj_camp_old", talentId: "tal_selly", role: "featured" },
        { projectId: "prj_camp_old", talentId: "tal_dracea", role: "featured" },
      ],
      exclusivities: [...data.exclusivities, { id: "exc_inna", talentId: "tal_inna", brandId: "brd_brizzo_fizz", startDate: "2026-01-01", endDate: "2026-03-31", ...STAMP }],
    };
    const brizzo = page("brd_brizzo_fizz", more);
    expect(brizzo.projects.map((p) => p.id)).toEqual(["prj_camp_a", "prj_camp_b", "prj_camp_brizzo_fizz", "prj_camp_old"]);
    expect(brizzo.talents.map((t) => `${t.name} ${t.projectCount}`)).toEqual(["tal_inna 2", "tal_selly 2", "tal_antonia 1", "tal_dracea 1"]);
    expect(brizzo.exclusivities.map((e) => e.talent.name)).toEqual(["tal_inna", "tal_selly"]);
    // The other Brands do not see them.
    expect(page("brd_kolvano", more).talents).toEqual([{ id: "tal_killa_fonic", name: "tal_killa_fonic", projectCount: 1 }]);
  });
});
