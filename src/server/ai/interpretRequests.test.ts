import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { readSeedFiles } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret, sameRequest } from "./interpret";
import { talentReferences } from "./interpretNames";
import { monthTable } from "./periods";

// What the model writes for questions with no text route: facts about one or
// two Talents, left out genres, and what no field can express.

const TODAY = "2026-12-19";
const data = readSeedFiles(join(process.cwd(), "data", "seed"));
const ask = async (question: string, ...answers: object[]) => {
  const model = fakeModel(...answers);
  return { answer: await interpret(question, data, TODAY, model.callModel), sent: model.sent };
};

describe("facts written by the model", () => {
  it("two Talents and no kind are their relationship", async () => {
    const { answer } = await ask("Ce au mai făcut Smiley cu Alex Velea prin proiecte?", { projectFacts: { talentId: "tal_smiley", withTalentId: "tal_alex_velea" } });
    expect(answer.warnings).toEqual([]);
    expect(answer.query).toMatchObject({ intent: "facts", projectFacts: { talentId: "tal_smiley", withTalentId: "tal_alex_velea", kind: "relationship" } });
  });

  it("a Talent the question does not name goes back to the model", async () => {
    const facts = { talentId: "tal_smiley", withTalentId: "tal_alex_velea", kind: "songs" };
    const { answer, sent } = await ask("Ce piese au mai scos Smiley cu Alex Velea?", { projectFacts: { ...facts, withTalentId: "tal_inna" } }, { projectFacts: facts });
    expect(sent).toHaveLength(2);
    expect(sent[1].user).toContain("tal_inna is not named in the question");
    expect(answer.query.projectFacts).toMatchObject(facts);
  });
});

it("excludeGenreIds becomes a negated condition", async () => {
  const { answer } = await ask("Un featuring pentru MIRA, dar nu trap.", { anchorType: "talent", anchorId: "tal_mira", projectType: "song", excludeGenreIds: ["gen_trap"] });
  expect(answer.query.condition).toEqual({ not: { field: "genreIds", value: "gen_trap" } });
  expect(answer.query.genreIds).toEqual([]);
});

it("notApplied keeps only words of the question", async () => {
  const { answer } = await ask("Cine ar fi bun la un podcast despre mașini?", { resultType: "people", projectType: "episode", notApplied: ["despre mașini", "buget mic"] });
  expect(answer.notApplied).toEqual(["despre mașini"]);
});

describe("gender", () => {
  const female = { resultType: "people", condition: { field: "gender", value: "female" } };
  it("is taken from an explicit word", async () => {
    const { answer, sent } = await ask("Recomandă artiste pentru o piesă nouă", female);
    expect(sent).toHaveLength(1);
    expect(answer.query.condition).toEqual(female.condition);
  });
  it("is never inferred from a plural", async () => {
    const { answer, sent } = await ask("Recomandă artiști pentru o piesă nouă", female, { resultType: "people" });
    expect(sent[1].user).toContain("never infer a gender criterion");
    expect(answer.query.condition).toBeNull();
  });
});

it("two unusable answers ask for a clarification instead of an error", async () => {
  const wrong = { anchorType: "talent", anchorId: "tal_nobody" };
  const { answer } = await ask("Cu cine ar trebui să lucreze Antonia?", wrong, wrong);
  expect(answer.warnings).toEqual([{ code: "out_of_scope", params: { reason: "clarify" } }]);
});

describe("sameRequest", () => {
  const same = sameRequest("Cu cine a lucrat Smiley?", data);
  it("refuses a correction that drops a named Talent or changes the mode", () => {
    expect(same('{"anchorId":"tal_smiley"}', '{"anchorId":"tal_inna"}')).toBe(false);
    expect(same('{"mode":"refine"}', '{"mode":"new"}')).toBe(false);
  });
  it("accepts another shape of the same request", () => {
    expect(same('{"projectFacts":{"talentId":"tal_smiley"}}', '{"condition":{"history":{"withTalentId":"tal_smiley"}}}')).toBe(true);
  });
});

it("talentReferences reads exact names and typing slips, and not a name inside a longer one", () => {
  expect(talentReferences("Ce a făcut Smliey?", data).has("tal_smiley")).toBe(true);
  expect([...talentReferences("Ce a făcut Smiley?", data)]).toEqual(["tal_smiley"]);
});

it("monthTable has the next and the last occurrence of each month", () => {
  const months = monthTable(TODAY);
  expect(months).toHaveLength(12);
  expect(months[1]).toEqual({ name: "February", next: { start: "2027-02-01", end: "2027-02-28" }, last: { start: "2026-02-01", end: "2026-02-28" } });
  expect(months[11].next).toEqual(months[11].last);
});

describe("two Talents named in the question", () => {
  it("are never a result on screen: selection becomes their relationship", async () => {
    const { answer, sent } = await ask("se potrivesc Delia și Connect-R?", { outOfScope: "selection" });
    expect(sent).toHaveLength(1);
    expect(answer.warnings).toEqual([]);
    expect(answer.query).toMatchObject({ intent: "facts", projectFacts: { kind: "relationship" } });
    const { talentId, withTalentId } = answer.query.projectFacts!;
    expect([talentId, withTalentId].sort()).toEqual(["tal_connect_r", "tal_delia"]);
  });

  it.each(["se potrivesc împreună?", "altcineva în locul lui Smiley", "se potrivesc Delia, Smiley și Connect-R?"])(
    "selection stays for %s", async (question) => {
      const { answer } = await ask(question, { outOfScope: "selection" });
      expect(answer.warnings[0].params).toEqual({ reason: "selection" });
    });

  it("another reason stays", async () => {
    const { answer } = await ask("E mai bun Selly sau Micutzu?", { outOfScope: "popularity" });
    expect(answer.warnings[0].params).toEqual({ reason: "popularity" });
  });
});

describe("never in a podcast", () => {
  const question = "Cine dintre ai noștri n-a apărut niciodată într-un podcast?";
  const genres = new Set(data.projectGenres.filter((g) => g.genreId === "gen_podcast_interview").map((g) => g.projectId));
  const parents = new Map(data.projects.map((p) => [p.id, p.parentId]));
  const isPodcast = (id: string | null | undefined): boolean => !!id && (genres.has(id) || isPodcast(parents.get(id)));
  // Every Role counts, also a host credited only on the series.
  const status = new Map(data.projects.map((p) => [p.id, p.status]));
  const present = new Set(data.projectTalents.filter((c) => isPodcast(c.projectId) && status.get(c.projectId) !== "proposed").map((c) => c.talentId));
  const expected = data.talents.filter((t) => !t.isExternal && !present.has(t.id)).map((t) => t.id).sort();

  it.each([
    { history: { types: ["episode"], roles: ["guest"], max: 0 } },
    { not: { history: { types: ["episode"], roles: ["guest"] } } },
    { history: { types: ["episode", "video_series"], max: 0 } },
    { history: { types: ["episode"], genreIds: ["gen_podcast_interview"], max: 0 } },
  ])("leaves out every Role, the host included, for %j", async (condition) => {
    const { answer, sent } = await ask(question, { intent: "facts", includeExternal: false, condition, notApplied: ["podcast"] });
    expect(sent).toHaveLength(1);
    expect(answer.warnings).toEqual([]);
    expect(answer.notApplied ?? []).toEqual([]);
    const ids = runEngine(answer.query, data, TODAY).facts!.map((f) => f.talentId);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.sort()).toEqual(expected);
  });

  it("keeps a Role the question names", async () => {
    const { answer } = await ask("Cine n-a fost niciodată invitat într-un podcast?", { intent: "facts", condition: { history: { types: ["episode"], roles: ["guest"], max: 0 } } });
    expect(JSON.stringify(answer.query.condition)).toContain('"roles":["guest"]');
  });

  it.each([{ includeExternal: false }, { condition: { history: { types: ["episode", "film"], max: 0 } } }])(
    "asks for a clarification when the answer cannot hold it: %j", async (fields) => {
      const { answer } = await ask(question, { intent: "facts", ...fields });
      expect(answer.warnings[0].params).toEqual({ reason: "clarify" });
    });

  it("leaves a positive question and a named podcast alone", async () => {
    const positive = { history: { types: ["episode"], roles: ["guest"] } };
    expect((await ask("Cine a fost invitat în podcasturi?", { intent: "facts", condition: positive })).answer.query.condition).toEqual(positive);
    const named = { history: { projectId: "prj_bigbro_podcast", scope: "descendants", max: 0 } };
    expect((await ask("Cine n-a fost niciodată la BigBro Podcast?", { intent: "facts", condition: named })).answer.query.condition).toEqual(named);
  });
});
