import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readSeedFiles } from "@/server/db/seedFiles";
import type { ActiveData } from "@/shared/activeData";
import { brandPageSchema } from "@/shared/pages";
import { buildBrandPage } from "./brandPage";

// GET /api/brands/{id} on the real Dataset (docs/01-architecture/api.md;
// docs/02-ui/screens/pages.md, Brand Page).

const data = readSeedFiles(join(process.cwd(), "data", "seed"));
const page = (id: string, from: ActiveData = data) => buildBrandPage(id, from)!;
const STAMP = { source: "Demonstration value", updatedAt: "2026-12-01T00:00:00Z" };

describe("Brand page", () => {
  it("every Brand of the Dataset gives a page of the agreed shape, with its own fields unchanged", () => {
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

  it("Brizzo Fizz: its category, its campaign, the people on it and its Exclusivity", () => {
    const brizzo = page("brd_brizzo_fizz");
    expect(brizzo.category).toEqual({ id: "cat_soft_drinks", nameRo: "Băuturi răcoritoare", nameEn: "Soft drinks" });
    expect(brizzo.audienceSegments.map((s) => s.nameRo)).toEqual(["Adolescenți urbani muzică și lifestyle", "Gen Z urban festivaluri și pop-culture"]);
    expect(brizzo.projects).toEqual([
      { id: "prj_camp_brizzo_fizz", title: "Brizzo Fizz: Vara fără pauză", type: "brand_campaign", startDate: "2025-05-01", endDate: "2025-08-31", status: "finished", ...STAMP },
    ]);
    expect(brizzo.talents).toEqual([{ id: "tal_selly", name: "Selly", projectCount: 1 }]);
    expect(brizzo.exclusivities).toEqual([
      { id: "exc_selly_brizzo_fizz", talent: { id: "tal_selly", name: "Selly" }, startDate: "2026-10-01", endDate: "2027-09-30", ...STAMP },
    ]);
  });

  it("with more records: campaigns newest first, people by count then name, Exclusivities earliest first", () => {
    const campaign = data.projects.find((p) => p.id === "prj_camp_brizzo_fizz")!;
    const more: ActiveData = {
      ...data,
      projects: [
        ...data.projects,
        { ...campaign, id: "prj_camp_b", startDate: "2026-07-01", endDate: "2026-07-31" },
        { ...campaign, id: "prj_camp_a", startDate: "2026-07-01", endDate: "2026-07-31" },
        { ...campaign, id: "prj_camp_old", startDate: "2024-01-01", endDate: "2024-02-01" },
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
    expect(brizzo.talents.map((t) => `${t.name} ${t.projectCount}`)).toEqual(["INNA 2", "Selly 2", "Antonia 1", "Drăcea 1"]);
    expect(brizzo.exclusivities.map((e) => e.talent.name)).toEqual(["INNA", "Selly"]);
    // The other Brands do not see them.
    expect(page("brd_kolvano", more).talents).toEqual([{ id: "tal_killa_fonic", name: "Killa Fonic", projectCount: 1 }]);
  });
});
