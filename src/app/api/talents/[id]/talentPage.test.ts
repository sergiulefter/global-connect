import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { indexData } from "@/engine/indexData";
import { testData } from "@/engine/testData";
import { readSeedFiles } from "@/server/db/seedFiles";
import type { ActiveData } from "@/shared/activeData";
import { talentPageSchema } from "@/shared/pages";
import type { Proposal } from "@/shared/proposal";
import { buildTalentPage } from "./talentPage";

// GET /api/talents/{id} on the real Dataset (docs/01-architecture/api.md;
// docs/02-ui/screens/pages.md, Talent Page).

const data = readSeedFiles(join(process.cwd(), "data", "seed"));
const page = (id: string, from: ActiveData = data, pending: Proposal[] = []) => buildTalentPage(id, from, pending)!;
const STAMP = { source: "test", updatedAt: "2026-12-01T00:00:00Z" };

/** A pending Proposal with only the fields that say whom it names. */
const proposal = (id: string, part: Pick<Proposal, "action" | "entity" | "recordId" | "before" | "after">): Proposal => ({
  id, ...part, summary: "Summary.", source: "Call", reason: "Reason.", origin: "form", status: "pending",
  createdAt: "2026-12-12T10:00:00Z", decidedBy: null, decidedAt: null,
});

describe("Talent page", () => {
  it("every Talent of the Dataset gives a page of the agreed shape, with its own fields unchanged", () => {
    for (const talent of data.talents) {
      const built = page(talent.id);
      expect(talentPageSchema.parse(built)).toEqual(built);
      expect(built).toMatchObject(talent);
    }
  });

  it("an id that is not a Talent gives no page", () => {
    expect(buildTalentPage("tal_nobody", data, [])).toBeNull();
    expect(buildTalentPage("prj_a_fost_o_gluma", data, [])).toBeNull();
  });

  it("the Project history is newest first, with the Role, the Brand and the other people", () => {
    const tanase = page("tal_george_tanase");
    expect(tanase.projects.map((p) => [p.id, p.startDate, p.role, p.brand, p.otherTalents.map((o) => o.name)])).toEqual([
      ["prj_nibiru_the_fool_2026_07_19", "2026-07-19", "comedian", null, ["Drăcea", "Mădălin Cîrje"]],
      ["prj_in_pielea_mea", "2026-02-10", "lead", null, []],
      ["prj_norocosii", "2025-06-06", "lead", null, ["Andra Gogan", "Ionuț Rusu"]],
      ["prj_salariatii_ep06", "2025-04-23", "featured", null, ["Ionuț Rusu"]],
      ["prj_salariatii_ep05", "2025-04-16", "featured", null, ["Ionuț Rusu"]],
      ["prj_salariatii_ep04", "2025-04-09", "featured", null, ["Ionuț Rusu"]],
      ["prj_salariatii_ep02", "2025-03-26", "featured", null, ["Ionuț Rusu"]],
      ["prj_salariatii", "2025-03-19", "featured", null, ["Ionuț Rusu", "Ruxit"]],
      ["prj_salariatii_ep01", "2025-03-19", "featured", null, ["Ionuț Rusu"]],
      ["prj_america_express_drumul_soarelui", "2023-10-21", "lead", null, ["Alexia Eram", "Ionuț Rusu", "Laura Giurcanu", "Sânziana Negru"]],
      ["prj_iumor_s14_iroast_victorie", "2023-06-16", "comedian", null, ["Dan Badea"]],
      ["prj_poligraf_ionut_rusu_george_tanase", "2023-04-26", "guest", null, ["Ionuț Rusu", "Selly"]],
      ["prj_iumor_s14_ep07", "2023-04-02", "comedian", null, ["Cătălin Bordea", "Dan Badea"]],
      ["prj_comedy_club_s3_ep01", "2019-10-06", "comedian", null, ["Micutzu"]],
    ]);
    expect(tanase.projects.find((p) => p.id === "prj_poligraf_ionut_rusu_george_tanase")).toMatchObject({ parentId: "prj_testul_poligraf", type: "episode", status: "finished" });
    expect(tanase.projects.find((p) => p.id === "prj_poligraf_ionut_rusu_george_tanase")?.source).toMatch(/^https:/);

    const selly = page("tal_selly");
    const dates = selly.projects.map((p) => p.startDate);
    expect(dates).toEqual([...dates].sort().reverse());

    const withBrand = testData({
      talents: [{ id: "tal_selly" }],
      brands: [{ id: "brd_brizzo_fizz", categoryId: "cat_soft_drinks" }],
      projects: [{ id: "prj_camp_brizzo_fizz", type: "brand_campaign", brandId: "brd_brizzo_fizz", startDate: "2025-05-01", talents: [["tal_selly", "featured"]] }],
    });
    expect(page("tal_selly", withBrand).projects.find((p) => p.id === "prj_camp_brizzo_fizz")).toMatchObject({
      role: "featured", brand: { id: "brd_brizzo_fizz", name: "brd_brizzo_fizz" }, otherTalents: [],
    });
  });

  it("collaborators come with the most shared Projects first, then by name", () => {
    expect(page("tal_george_tanase").collaborators).toEqual([
      { id: "tal_ionut_rusu", name: "Ionuț Rusu", sharedProjectCount: 9 },
      { id: "tal_dan_badea", name: "Dan Badea", sharedProjectCount: 2 },
      { id: "tal_alexia_eram", name: "Alexia Eram", sharedProjectCount: 1 },
      { id: "tal_andra_gogan", name: "Andra Gogan", sharedProjectCount: 1 },
      { id: "tal_catalin_bordea", name: "Cătălin Bordea", sharedProjectCount: 1 },
      { id: "tal_laura_giurcanu", name: "Laura Giurcanu", sharedProjectCount: 1 },
      { id: "tal_micutzu", name: "Micutzu", sharedProjectCount: 1 },
      { id: "tal_ruxit", name: "Ruxit", sharedProjectCount: 1 },
      { id: "tal_sanziana_negru", name: "Sânziana Negru", sharedProjectCount: 1 },
      { id: "tal_selly", name: "Selly", sharedProjectCount: 1 },
    ]);
    const selly = page("tal_selly").collaborators;
    expect(selly).toHaveLength(49);
    expect(selly.slice(0, 7).map((c) => `${c.name} ${c.sharedProjectCount}`)).toEqual([
      "Adrian Elicopter 7", "Costi Max 7", "Drăcea 5", "Albert NBN 4", "BRomania 4", "Iorga 4", "Gheboasă 3",
    ]);
  });

  it("Brands worked with are counted from the Projects, largest count first", () => {
    expect(page("tal_george_tanase").brandsWorkedWith).toEqual([]);
    const brandFixture = testData({
      talents: [{ id: "tal_selly" }, { id: "tal_killa_fonic" }],
      brands: [
        { id: "brd_brizzo_fizz", categoryId: "cat_soft_drinks" },
        { id: "brd_kolvano", categoryId: "cat_soft_drinks" },
      ],
      projects: [
        { id: "prj_camp_brizzo_fizz", type: "brand_campaign", brandId: "brd_brizzo_fizz", talents: [["tal_selly", "featured"]] },
        { id: "prj_camp_kolvano", type: "brand_campaign", brandId: "brd_kolvano", talents: [["tal_killa_fonic", "featured"]] },
      ],
    });
    expect(page("tal_selly", brandFixture).brandsWorkedWith).toEqual([
      {
        id: "brd_brizzo_fizz", name: "brd_brizzo_fizz", categoryId: "cat_soft_drinks",
        category: { id: "cat_soft_drinks", nameRo: "cat_soft_drinks", nameEn: "cat_soft_drinks" }, projectCount: 1,
      },
    ]);

    const second = { ...brandFixture.projects.find((p) => p.id === "prj_camp_kolvano")!, id: "prj_camp_kolvano_2" };
    const more: ActiveData = {
      ...brandFixture,
      projects: [...brandFixture.projects, second],
      projectTalents: [...brandFixture.projectTalents, { projectId: second.id, talentId: "tal_selly", role: "featured" }, { projectId: "prj_camp_kolvano", talentId: "tal_selly", role: "featured" }],
    };
    expect(page("tal_selly", more).brandsWorkedWith.map((b) => `${b.name} ${b.projectCount}`)).toEqual(["brd_kolvano 2", "brd_brizzo_fizz 1"]);
    // Nothing is stored: the same change is seen in the collaborators.
    expect(page("tal_selly", more).collaborators.find((c) => c.id === "tal_killa_fonic")?.sharedProjectCount).toBe(1);
  });

  it("the linked lists come by Romanian name, Roles and Platforms in the order of the data model", () => {
    const tanase = page("tal_george_tanase");
    expect(tanase.division).toEqual({ id: "div_global_talent_united", name: "Global Talent United" });
    expect(tanase.genres.map((g) => g.nameRo)).toEqual(["Comedie", "Film / Ficțiune"]);
    expect(tanase.skills.map((s) => s.nameRo)).toEqual(["Actorie", "Experiență ca invitat în episoade video", "Experiență în concursuri reality de aventură", "Experiență în distribuția unui film", "Improvizație", "Prezență scenică", "Scriere de comedie", "Stand-up comedy"]);
    expect(tanase.audienceSegments).toHaveLength(3);
    expect(tanase.roles).toEqual(["lead", "guest", "comedian"]);
    expect(tanase.platforms).toEqual(["youtube", "live"]);
  });

  it("Exclusivities and unavailability carry their source, earliest start first", () => {
    const fixture = testData({
      talents: [
        {
          id: "tal_killa_fonic",
          exclusive: [
            ["brd_kolvano", "2026-09-01", "2027-08-31"],
            ["brd_pufito", "2026-01-01", "2026-06-30"],
          ],
          unavailable: [
            ["2027-02-01", "2027-02-14"],
            ["2026-12-20", "2026-12-27"],
          ],
        },
      ],
      brands: [
        { id: "brd_kolvano", categoryId: "cat_soft_drinks" },
        { id: "brd_pufito", categoryId: "cat_snacks" },
      ],
    });
    const killa = page("tal_killa_fonic", fixture);
    expect(killa.exclusivities.map((e) => e.brand.name)).toEqual(["brd_pufito", "brd_kolvano"]);
    expect(killa.exclusivities[0]).toMatchObject({ startDate: "2026-01-01", endDate: "2026-06-30", source: "test" });
    // Each Brand comes with its own Brand Category, in both languages, so the page needs no second request.
    for (const { brand } of killa.exclusivities) {
      expect(brand.category).toEqual(fixture.brandCategories.find((c) => c.id === fixture.brands.find((b) => b.id === brand.id)!.categoryId));
    }
    expect(killa.exclusivities[0].brand.category.id).not.toBe("cat_soft_drinks");
    expect(killa.unavailability.map((u) => [u.startDate, u.endDate, u.source])).toEqual([
      ["2026-12-20", "2026-12-27", "test"],
      ["2027-02-01", "2027-02-14", "test"],
    ]);
  });

  it("a Restriction names the other Talent, whichever side this one is on", () => {
    expect(page("tal_selly").restrictions).toEqual([]);
    const more: ActiveData = {
      ...data,
      restrictions: [
        { id: "res_1", talentAId: "tal_selly", talentBId: "tal_smiley", reason: "Demo", ...STAMP },
        { id: "res_2", talentAId: "tal_antonia", talentBId: "tal_selly", reason: "Demo 2", ...STAMP },
        { id: "res_3", talentAId: "tal_inna", talentBId: "tal_smiley", reason: "Demo 3", ...STAMP },
      ],
    };
    expect(page("tal_selly", more).restrictions).toEqual([
      { id: "res_2", talent: { id: "tal_antonia", name: "Antonia" }, reason: "Demo 2", ...STAMP },
      { id: "res_1", talent: { id: "tal_smiley", name: "Smiley" }, reason: "Demo", ...STAMP },
    ]);
  });

  it("the pending Proposals are the ones that name this Talent, in the order they were read", () => {
    const pending = [
      proposal("prp_1", { action: "add", entity: "unavailability", recordId: null, before: null, after: { talentId: "tal_george_tanase", startDate: "2026-12-13", endDate: "2027-02-13", reason: null } }),
      proposal("prp_2", { action: "edit", entity: "talent", recordId: "tal_selly", before: { fee: 1 }, after: { fee: 2 } }),
      proposal("prp_3", { action: "add", entity: "restriction", recordId: null, before: null, after: { talentAId: "tal_selly", talentBId: "tal_george_tanase", reason: null } }),
      proposal("prp_4", { action: "edit", entity: "talent", recordId: "tal_george_tanase", before: { fee: 1 }, after: { fee: 2 } }),
      proposal("prp_5", { action: "add", entity: "project", recordId: null, before: null, after: { title: "Episod", talents: [{ talentId: "tal_george_tanase", role: "guest" }] } }),
      proposal("prp_6", { action: "remove", entity: "unavailability", recordId: "una_x", before: { talentId: "tal_george_tanase", startDate: "2026-12-13", endDate: "2027-02-13", reason: null }, after: null }),
    ];
    expect(page("tal_george_tanase", data, pending).pendingProposals.map((p) => p.id)).toEqual(["prp_1", "prp_3", "prp_4", "prp_5", "prp_6"]);
    expect(page("tal_selly", data, pending).pendingProposals.map((p) => p.id)).toEqual(["prp_2", "prp_3"]);
    expect(page("tal_inna", data, pending).pendingProposals).toEqual([]);
  });
});

it("keeps historical appearances separate from co-credits and collaborator counts", () => {
  const albert = page("tal_albert_nbn");
  expect(albert.projects.find((p) => p.id === "prj_poligraf_best_of_prieteni")).toMatchObject({
    appearanceOnly: "compilation", role: "guest", otherTalents: [],
  });
  expect(albert.collaborators.some((c) => ["tal_speak", "tal_gheboasa"].includes(c.id))).toBe(false);
  expect(page("tal_micutzu").projects.find((p) => p.id === "prj_intre_showuri")).toMatchObject({
    appearanceOnly: "series_guest", otherTalents: [],
  });
  expect(page("tal_teo_teohari").projects.find((p) => p.id === "prj_intre_showuri")?.otherTalents.map((t) => t.id))
    .toEqual(["tal_costel_bojog", "tal_vio_dragu"]);
});

it("retains the archive and agrees with Engine paths for every Talent", () => {
  const date = "2026-12-17";
  const index = indexData(data, date);
  for (const { id } of data.talents) {
    const { projects, collaborators } = buildTalentPage(id, data, [], date)!;
    expect(projects.map((p) => p.id).sort()).toEqual(
      data.projectTalents.filter((c) => c.talentId === id).map((c) => c.projectId).sort(),
    );
    expect(collaborators.map((c) => c.id).sort()).toEqual([...index.collaboratorsOf(id)].sort());
    for (const c of collaborators) {
      expect(c.sharedProjectCount).toBe(index.sharedProjects(id, c.id).length);
    }
  }
});
