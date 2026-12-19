import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { testData } from "@/engine/testData";
import { readSeedFiles } from "@/server/db/seedFiles";
import { answerSchema, type Answer } from "@/shared/api";
import { answerQuery, readQuery, type Checked } from "./answer";

// POST /api/opportunities without the Store and the clock, on the real Dataset.

const TODAY = "2026-12-13";
const store = { data: readSeedFiles(join(process.cwd(), "data", "seed")), dataVersion: 3 };

/** The whole endpoint: the body in, the answer or the refusal out. */
function post(body: unknown): Checked<Answer> {
  const query = readQuery(body);
  return query.ok ? answerQuery(query.value, store, TODAY) : query;
}
const answerOf = (body: unknown): Answer => {
  const result = post(body);
  if (!result.ok) throw new Error(result.message);
  return result.value;
};
const refusalOf = (body: unknown): string => {
  const result = post(body);
  return result.ok ? "accepted" : result.message;
};

// demo-script.md, step 1: a guest for A fost o Glumă in January 2027.
const STEP_1 = {
  anchorType: "project",
  anchorId: "prj_a_fost_o_gluma",
  periodStart: "2027-01-01",
  periodEnd: "2027-01-31",
  roles: ["guest"],
};

describe("POST /api/opportunities: the answer", () => {
  const answer = answerOf({ query: STEP_1 });

  it("has the shape of api.md", () => {
    expect(answerSchema.safeParse(answer).success).toBe(true);
    expect(Object.keys(answer)).toEqual(["query", "dataVersion", "warnings", "hidden", "anchor", "opportunities", "availabilityKnown", "capacity"]);
    expect(answer.capacity).toMatchObject({ kind: "project", blocked: false, missing: [] });
  });

  it("offers The Motans a music video and a song and preserves a chosen format", () => {
    const query = { resultType: "ideas", anchorType: "talent", anchorId: "tal_the_motans", limit: 2 };
    const automatic = answerSchema.parse(answerOf({ query }));
    expect(automatic.query.projectType).toBeNull();
    expect(automatic.ideaFormats).toMatchObject([
      { type: "music_video", lineup: false, count: 9 }, { type: "song", lineup: false },
    ]);
    for (const format of automatic.ideaFormats!) {
      expect(store.data.projectTalents).toContainEqual(expect.objectContaining({
        projectId: format.projectId, talentId: query.anchorId, role: format.role,
      }));
    }
    expect(automatic.opportunities.map((o) => o.ideaType)).toEqual(["music_video", "music_video"]);
    const selected = answerSchema.parse(answerOf({ query: { ...query, projectType: "song" } }));
    expect(selected.ideaFormats).toBeUndefined();
    expect(selected.opportunities.map((o) => o.ideaType)).toEqual(["song", "song"]);
  });

  it("returns the complete Query, with the defaults of its Anchor", () => {
    expect(answer.query).toMatchObject({ ...STEP_1, resultType: "people", goal: "similar_audience", limit: 10 });
    expect(answer.query.additionalTalentIds).toEqual([]);
    expect(answer.query.groupConditions).toEqual([]);
    expect(answer.query.positions).toEqual([]);
    expect(Object.keys(answer.query)).toHaveLength(33);
  });

  it("carries the Data Version of the data it was calculated from", () => {
    expect(answer.dataVersion).toBe(3);
  });

  it("is the Engine's answer for demo step 1: automatic Entertainment scoring, one person a card", () => {
    expect(answer.opportunities.slice(0, 2).map((o) => [o.id, o.score])).toEqual([
      ["tal_dracea", 71],
      ["tal_bromania", 69],
    ]);
    expect(answer.opportunities).toHaveLength(10);
    expect(answer.opportunities.every((o) => o.members.length === 1)).toBe(true);
    expect(answer.warnings).toEqual([]);
  });

  it("reports availabilityKnown only when the Query has a period", () => {
    const withoutPeriod = answerOf({ query: { anchorType: "project", anchorId: "prj_a_fost_o_gluma", roles: ["guest"] } });
    expect(withoutPeriod.availabilityKnown).toBeUndefined();
    expect(answer.availabilityKnown).toBe(false);
    const covered = {
      ...store,
      data: {
        ...store.data,
        unavailability: store.data.talents.map((t, i) => ({
          id: `u_${i}`, talentId: t.id, startDate: "2027-06-01", endDate: "2027-06-02", reason: "Tour", source: "test", updatedAt: TODAY,
        })),
      },
    };
    const parsed = readQuery({ query: STEP_1 });
    if (!parsed.ok) throw new Error(parsed.message);
    const known = answerQuery(parsed.value, covered, TODAY);
    if (!known.ok) throw new Error(known.message);
    expect(known.value.availabilityKnown).toBe(true);
  });

  it("an empty Query is a valid one: groups of two, no Anchor", () => {
    const groups = answerOf({ query: {} });
    expect(groups.anchor).toBeNull();
    expect(groups.query).toMatchObject({ resultType: "groups", groupSize: 2, goal: "balanced" });
    expect(groups.opportunities[0].members).toHaveLength(2);
  });
});

describe("POST /api/opportunities: the Anchor", () => {
  const anchorOf = (anchorType: string, anchorId: string) => answerOf({ query: { anchorType, anchorId } }).anchor;

  it("is named by its name or its title", () => {
    expect(anchorOf("project", "prj_a_fost_o_gluma")).toEqual({
      type: "project",
      id: "prj_a_fost_o_gluma",
      name: store.data.projects.find((p) => p.id === "prj_a_fost_o_gluma")?.title,
    });
    expect(anchorOf("talent", "tal_selly")).toEqual({ type: "talent", id: "tal_selly", name: "Selly" });
    const withBrand = testData({
      talents: [{ id: "tal_a" }],
      brands: [{ id: "brd_brizzo_fizz", categoryId: "cat_soft_drinks" }],
      projects: [{ id: "prj_camp", type: "brand_campaign", brandId: "brd_brizzo_fizz", talents: [["tal_a", "featured"]] }],
    });
    const parsed = readQuery({ query: { anchorType: "brand", anchorId: "brd_brizzo_fizz" } });
    if (!parsed.ok) throw new Error(parsed.message);
    const brandResult = answerQuery(parsed.value, { data: withBrand, dataVersion: 1 }, TODAY);
    if (!brandResult.ok) throw new Error(brandResult.message);
    expect(brandResult.value.anchor).toEqual({ type: "brand", id: "brd_brizzo_fizz", name: "brd_brizzo_fizz" });
  });

  it("a Genre or an Audience Segment is named by nameRo", () => {
    const [genre] = store.data.genres;
    const [segment] = store.data.audienceSegments;
    expect(anchorOf("genre", genre.id)).toEqual({ type: "genre", id: genre.id, name: genre.nameRo });
    expect(anchorOf("segment", segment.id)).toEqual({ type: "segment", id: segment.id, name: segment.nameRo });
  });
});

describe("POST /api/opportunities: a wrong body is invalid_request", () => {
  it("a body that is not an object with a query", () => {
    for (const body of [undefined, null, "text", 7, [], {}, { query: null }, { query: "people" }]) {
      expect(refusalOf(body)).not.toBe("accepted");
    }
    expect(refusalOf({})).toContain("query");
  });

  it("a field next to query, or a field the Query does not have", () => {
    expect(refusalOf({ query: {}, language: "ro" })).toContain("language");
    expect(refusalOf({ query: { anchor: "prj_a_fost_o_gluma" } })).toContain("anchor");
  });

  it("a value of the wrong kind", () => {
    expect(refusalOf({ query: { ...STEP_1, roles: ["visitor"] } })).toContain("roles");
    expect(refusalOf({ query: { ...STEP_1, limit: 11 } })).toContain("limit");
    expect(refusalOf({ query: { ...STEP_1, periodStart: "January" } })).toContain("periodStart");
  });

  it("a Query that breaks a rule, named by its number", () => {
    expect(refusalOf({ query: { anchorType: "project" } })).toContain("rule 1");
    expect(refusalOf({ query: { intent: "facts", resultType: "groups" } })).toContain("intent");
    expect(refusalOf({ query: { anchorType: "brand", anchorId: "brd_brizzo_fizz", resultType: "groups" } })).toContain("rule 3");
    expect(refusalOf({ query: { ...STEP_1, periodEnd: "2026-12-31" } })).toContain("rule 4");
  });

  it("an id that is not in Active Data (rule 7), with the field and the id", () => {
    expect(refusalOf({ query: { ...STEP_1, anchorId: "prj_none" } })).toContain("anchorId: prj_none");
    expect(refusalOf({ query: { ...STEP_1, skillIds: ["skl_none"] } })).toContain("skillIds: skl_none");
    // An id of another kind is not an id of this kind.
    expect(refusalOf({ query: { anchorType: "brand", anchorId: "prj_a_fost_o_gluma" } })).toContain("rule 7");
  });
});

it("returns the confirmed members per group condition and rejects a stale skill", () => {
  const withSkill = (value: string) => ({ query: {
    resultType: "groups", anchorType: "project", anchorId: "prj_testul_poligraf", roles: ["guest"],
    groupConditions: [{ operator: "exactly", count: 1, condition: { field: "skillIds", value } }],
  } });
  const result = answerSchema.parse(answerOf(withSkill("skl_improvisation")));
  expect(result.opportunities).toHaveLength(10);
  for (const o of result.opportunities) {
    const qualified = o.members.filter((member) => store.data.talentSkills.some((s) =>
      s.talentId === member.id && s.skillId === "skl_improvisation"));
    expect(qualified).toHaveLength(1);
    expect(o.groupEvidence).toEqual([{ talentIds: [qualified[0].id], unknownIds: [] }]);
  }
  expect(refusalOf(withSkill("missing"))).toContain("missing");
});

describe("Project facts", () => {
  const projectFacts = { kind: "songs", talentId: "tal_delia", withTalentId: "tal_the_motans" };

  it("serves dated evidence without ranking or casting", () => {
    const result = answerSchema.parse(answerOf({ query: { intent: "facts", projectFacts } }));
    expect(result.opportunities).toEqual([]);
    expect(result.projectFacts?.credits.map((r) => r.projectId)).toEqual(["prj_delia_ramai", "prj_the_motans_weekend"]);
    expect(result.projectFacts?.credits[0].participants).toHaveLength(2);
  });

  it("rejects unknown ids, conflicting filters and incomplete relationships", () => {
    for (const patch of [{ intent: "rank" }, { roles: ["lead"] }, { resultType: "people" },
      { projectFacts: { ...projectFacts, withTalentId: "missing" } },
      { projectFacts: { ...projectFacts, projectId: "missing" } },
      { projectFacts: { ...projectFacts, talentId: "missing" } },
      { projectFacts: { kind: "relationship", talentId: "tal_delia" } }]) {
      expect(post({ query: { intent: "facts", projectFacts, ...patch } }).ok).toBe(false);
    }
  });
});
