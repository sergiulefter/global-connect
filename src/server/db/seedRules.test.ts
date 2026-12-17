import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { testData, type TestData } from "../../engine/testData";
import type { ActiveData } from "../../shared/activeData";
import { checkGraphRules } from "./graphRules";
import { loadDataset, readSeedFiles } from "./seedFiles";
import { checkRecordRules } from "./seedRules";

// A small Dataset that keeps every rule: two Talents on one Project of a
// Brand, each list used once.
const GOOD: TestData = {
  talents: [
    { id: "tal_a", genres: ["gen_pop"], segments: ["seg_one"], skills: ["skl_sing"], roles: ["lead"], platforms: ["youtube"] },
    { id: "tal_b", divisionId: "div_b" },
  ],
  brands: [{ id: "brd_one", categoryId: "cat_drinks", segments: ["seg_one"] }],
  projects: [
    { id: "prj_show", type: "video_series", status: "active", talents: [["tal_a", "host"]], openRoles: [["guest", 1]] },
    { id: "prj_ep", type: "episode", parentId: "prj_show", talents: [["tal_a", "host"], "tal_b"] },
    { id: "prj_ad", type: "brand_campaign", brandId: "brd_one", talents: ["tal_b"], platforms: ["tiktok"] },
  ],
};

/** The good Dataset with one change. */
function broken(change: (data: ActiveData) => void): ActiveData {
  const data = structuredClone(testData(GOOD));
  change(data);
  return data;
}
const STAMP = { source: "test", updatedAt: "2026-12-01T00:00:00Z" };

describe("the rules across records (data-model.md)", () => {
  it("the good Dataset breaks none", () => {
    expect(checkRecordRules(testData(GOOD))).toEqual([]);
    expect(checkGraphRules(testData(GOOD))).toEqual([]);
  });

  it("an id must start with the prefix of its table", () => {
    const data = broken((d) => (d.talents[1].id = "person_b"));
    expect(checkRecordRules(data)).toContain('talents.json: row 2, id: "person_b" does not start with tal_');
  });

  it("an id may not repeat", () => {
    const data = broken((d) => d.genres.push({ ...d.genres[0] }));
    expect(checkRecordRules(data)).toEqual(["genres.json: row 2, id: the same as row 1"]);
  });

  it("the names of Divisions, Talents and Brands are unique", () => {
    expect(checkRecordRules(broken((d) => (d.divisions[1].name = d.divisions[0].name)))).toEqual([
      "divisions.json: row 2, name: the same as row 1",
    ]);
    expect(checkRecordRules(broken((d) => (d.talents[1].name = d.talents[0].name)))).toEqual([
      "talents.json: row 2, name: the same as row 1",
    ]);
    const twoBrands = broken((d) => d.brands.push({ ...d.brands[0], id: "brd_two" }));
    expect(checkRecordRules(twoBrands)).toEqual(["brands.json: row 2, name: the same as row 1"]);
  });

  it("the pair of a link table is unique; a Talent has one Role on a Project", () => {
    const sameGenre = broken((d) => d.talentGenres.push({ ...d.talentGenres[0] }));
    expect(checkRecordRules(sameGenre)).toEqual(["talentGenres.json: row 2, talentId + genreId: the same as row 1"]);
    const twoRoles = broken((d) => d.projectTalents.push({ ...d.projectTalents[0], role: "producer" }));
    expect(checkRecordRules(twoRoles)).toEqual(["projectTalents.json: row 5, projectId + talentId: the same as row 1"]);
    const sameOpenRole = broken((d) => d.projectRoles.push({ ...d.projectRoles[0], count: 2 }));
    expect(checkRecordRules(sameOpenRole)).toEqual(["projectRoles.json: row 2, projectId + role: the same as row 1"]);
  });

  it("every id a record points to must exist, and the message names the file and the field", () => {
    const cases: [(d: ActiveData) => void, string][] = [
      [(d) => (d.talents[0].divisionId = "div_none"), 'talents.json: row 1, divisionId: "div_none" is not an id in divisions.json'],
      [(d) => (d.talentGenres[0].genreId = "gen_none"), 'talentGenres.json: row 1, genreId: "gen_none" is not an id in genres.json'],
      [(d) => (d.projectTalents[0].talentId = "tal_none"), 'projectTalents.json: row 1, talentId: "tal_none" is not an id in talents.json'],
      [(d) => (d.projects[1].parentId = "prj_none"), 'projects.json: row 2, parentId: "prj_none" is not an id in projects.json'],
      [(d) => (d.projects[2].brandId = "brd_none"), 'projects.json: row 3, brandId: "brd_none" is not an id in brands.json'],
      [(d) => (d.brands[0].categoryId = "cat_none"), 'brands.json: row 1, categoryId: "cat_none" is not an id in brandCategories.json'],
      [(d) => (d.brandAudiences[0].segmentId = "seg_none"), 'brandAudiences.json: row 1, segmentId: "seg_none" is not an id in audienceSegments.json'],
      [
        (d) => d.exclusivities.push({ id: "exc_1", talentId: "tal_a", brandId: "brd_none", startDate: "2026-01-01", endDate: "2026-02-01", ...STAMP }),
        'exclusivities.json: row 1, brandId: "brd_none" is not an id in brands.json',
      ],
      [
        (d) => d.restrictions.push({ id: "res_1", talentAId: "tal_a", talentBId: "tal_none", reason: "test", ...STAMP }),
        'restrictions.json: row 1, talentBId: "tal_none" is not an id in talents.json',
      ],
    ];
    for (const [change, message] of cases) expect(checkRecordRules(broken(change))).toContain(message);
  });

  it("a Parent Project can be nested but cycles are refused", () => {
    const data = broken((d) => {
      d.projects.push({ ...d.projects[1], id: "prj_deep", parentId: "prj_ep" });
      d.projectTalents.push({ projectId: "prj_deep", talentId: "tal_a", role: "host" });
    });
    expect(checkRecordRules(data)).toEqual([]);
    data.projects[0].parentId = "prj_deep";
    expect(checkRecordRules(data)).toContain("projects.json: row 4, parentId: a Project cannot be its own ancestor");
  });

  it("a Project that is not proposed has at least one Talent", () => {
    const empty = { ...testData(GOOD).projects[0], id: "prj_empty", type: "song" as const, parentId: null };
    const finished = broken((d) => d.projects.push({ ...empty, status: "finished" }));
    expect(checkRecordRules(finished)).toEqual([
      "projects.json: row 4, status: a Project that is finished needs at least one Talent",
    ]);
    expect(checkRecordRules(broken((d) => d.projects.push({ ...empty, status: "proposed" })))).toEqual([]);
  });

  it("a hosted series needs the actual episode host, who can be a substitute", () => {
    const noHost = broken((d) => d.projectTalents.splice(1, 1));
    expect(checkRecordRules(noHost)).toEqual([
      'projects.json: row 2, parentId: the episode does not list "tal_a", a host of "prj_show" (projectTalents.json)',
    ]);
    const substitute = structuredClone(noHost);
    substitute.projectTalents[1].role = "host";
    expect(checkRecordRules(substitute)).toEqual([]);
    const producerOnly = broken((d) => {
      d.projectTalents[0].role = "producer";
      d.projectTalents.splice(1, 1);
    });
    expect(checkRecordRules(producerOnly)).toEqual([]);
  });

  it("an External Talent belongs to div_externi; the rule does not run the other way", () => {
    const elsewhere = broken((d) => (d.talents[1].isExternal = true));
    expect(checkRecordRules(elsewhere)).toEqual([
      'talents.json: row 2, divisionId: an External Talent belongs to div_externi, not "div_b"',
    ]);
    const externals = (d: ActiveData) => {
      d.divisions.push({ id: "div_externi", name: "Colaboratori externi" });
      d.talents[1].divisionId = "div_externi";
    };
    expect(checkRecordRules(broken(externals))).toEqual([]);
    const external = broken((d) => {
      externals(d);
      d.talents[1].isExternal = true;
    });
    expect(checkRecordRules(external)).toEqual([]);
  });
});

describe("Graph rule 1: no orphans", () => {
  it("a Talent needs a Genre, an Audience Segment or a Project", () => {
    const data = broken((d) => d.talents.push({ ...d.talents[1], id: "tal_alone", name: "Alone" }));
    expect(checkGraphRules(data)).toContain(
      'talents.json: row 3, id: "tal_alone" has no Genre, no Audience Segment and no Project (Graph rule 1)',
    );
  });

  it("a Brand needs a Project", () => {
    const data = broken((d) => d.brands.push({ ...d.brands[0], id: "brd_idle", name: "Idle" }));
    expect(checkGraphRules(data)).toContain('brands.json: row 2, id: "brd_idle" has no Project (Graph rule 1)');
  });

  it("every Genre, Audience Segment, Skill, Brand Category and Division is used", () => {
    const named = { nameRo: "x", nameEn: "x" };
    const data = broken((d) => {
      d.genres.push({ id: "gen_idle", ...named });
      d.audienceSegments.push({ ...d.audienceSegments[0], id: "seg_idle" });
      d.skills.push({ id: "skl_idle", ...named });
      d.brandCategories.push({ id: "cat_idle", ...named });
      d.divisions.push({ id: "div_idle", name: "Idle" });
    });
    expect(checkGraphRules(data).filter((p) => p.includes("Graph rule 1"))).toEqual([
      'genres.json: row 2, id: "gen_idle" is used by no Talent and no Project (Graph rule 1)',
      'audienceSegments.json: row 2, id: "seg_idle" is used by no Talent, no Project and no Brand (Graph rule 1)',
      'skills.json: row 2, id: "skl_idle" is used by no Talent and no Project (Graph rule 1)',
      'brandCategories.json: row 2, id: "cat_idle" is used by no Brand (Graph rule 1)',
      'divisions.json: row 3, id: "div_idle" is used by no Talent (Graph rule 1)',
    ]);
  });
});

describe("Graph rule 2: one whole", () => {
  // A second island: a Talent in its own Division with its own Genre. No orphan, yet cut off.
  const island = (d: ActiveData) => {
    d.divisions.push({ id: "div_far", name: "Far" });
    d.genres.push({ id: "gen_far", nameRo: "x", nameEn: "x" });
    d.talents.push({ ...d.talents[1], id: "tal_far", name: "Far", divisionId: "div_far" });
    d.talentGenres.push({ talentId: "tal_far", genreId: "gen_far" });
  };

  it("names every record that cannot be reached from the rest", () => {
    expect(checkGraphRules(broken(island))).toEqual([
      'divisions.json: row 3, id: "div_far" cannot be reached from the rest of the data (Graph rule 2)',
      'genres.json: row 2, id: "gen_far" cannot be reached from the rest of the data (Graph rule 2)',
      'talents.json: row 3, id: "tal_far" cannot be reached from the rest of the data (Graph rule 2)',
    ]);
  });

  it("one link in either direction joins the island", () => {
    const joined = broken((d) => {
      island(d);
      d.projectTalents.push({ projectId: "prj_show", talentId: "tal_far", role: "guest" });
    });
    expect(checkGraphRules(joined)).toEqual([]);
  });

  it("a shared Platform or Role is a value, not a record: it joins nothing", () => {
    const data = broken((d) => {
      island(d);
      d.talentPlatforms.push({ talentId: "tal_far", platform: "youtube" });
      d.talentRoles.push({ talentId: "tal_far", role: "lead" });
    });
    expect(checkGraphRules(data)).toHaveLength(3);
  });
});

describe("the real Dataset", () => {
  const dir = join(process.cwd(), "data", "seed");

  it("keeps every rule across records and Graph rules 1 and 2", () => {
    const data = readSeedFiles(dir);
    expect(checkRecordRules(data)).toEqual([]);
    expect(checkGraphRules(data)).toEqual([]);
    expect(loadDataset(dir)).toEqual(data);
  });
});
