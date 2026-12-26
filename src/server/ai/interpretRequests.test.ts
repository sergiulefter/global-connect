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
  const { answer } = await ask("Cine ar fi bun la un podcast despre eclipse?", { resultType: "people", projectType: "episode", notApplied: ["despre eclipse", "buget mic"] });
  expect(answer.notApplied).toEqual(["despre eclipse"]);
});

it.each([
  ["Cine ar fi bun la un podcast despre mașini?", "despre mașini", "skl_auto_content"],
  ["Who would fit a slot on a podcast about cars?", "about cars", "skl_auto_content"],
  ["Who would be good for a podcast about gaming?", "gaming", "skl_gaming_content"],
])("uses a documented content Skill for %s", async (text, topic, skill) => {
  const { answer } = await ask(text, { resultType: "people", genreIds: ["gen_podcast_interview"], notApplied: [topic] });
  expect(answer.query).toMatchObject({ projectType: "video_series", genreIds: [], skillIds: [skill] });
  expect(answer.notApplied).toBeUndefined();
  if (skill === "skl_auto_content") {
    expect(runEngine(answer.query, data, TODAY).opportunities.map(o => o.id)).toEqual(["tal_zbir"]);
  }
});

it("retains explicit podcast experience alongside the new topic", async () => {
  const condition = { history: { projectId: "prj_fain_si_simplu", scope: "descendants" } };
  const question = "Who previously appeared on Fain & Simplu and would be good for a podcast about cars?";
  const { answer } = await ask(question, { resultType: "people", intent: "rank", condition, notApplied: ["about cars"] });
  expect(answer.query).toMatchObject({ condition, skillIds: ["skl_auto_content"] });
  expect(answer.notApplied).toBeUndefined();
});

it("leaves other missing criteria visible when applying a topic", async () => {
  const { answer } = await ask("Cu buget mic, cine ar fi bun la un podcast despre mașini?", {
    resultType: "people", skillIds: ["skl_auto_content"], notApplied: ["mașini", "buget mic"],
  });
  expect(answer.query.skillIds).toEqual(["skl_auto_content"]);
  expect(answer.notApplied).toEqual(["buget mic"]);
});

describe("gender", () => {
  const female = { resultType: "people", condition: { field: "gender", value: "female" } };
  it("is taken with the word of the question that asks for it", async () => {
    const { answer, sent } = await ask("Recomandă artiste pentru o piesă nouă", { ...female, genderWord: "artiste" });
    expect(sent).toHaveLength(1);
    expect(answer.query.condition).toEqual(female.condition);
  });
  it.each([
    ["without that word", "Recomandă artiști pentru o piesă nouă", undefined],
    ["with a word the question does not have", "Recomandă artiști pentru o piesă nouă", "artiste"],
    ["with a generic word", "Recomandă artiști pentru o piesă nouă", "artiști"],
    ["with an unrelated word", "Find singers", "singers"],
    ["with conflicting evidence", "Recommend men", "men"],
    ["with a name", "Cine s-ar potrivi cu Delia?", "Delia"],
  ])("goes back to the model %s", async (_, question, genderWord) => {
    const { answer, sent } = await ask(question, { ...female, genderWord }, { resultType: "people" });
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
    const { answer, sent } = await ask("Ce legătură există între Delia și Connect-R?", { outOfScope: "selection" });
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

describe("on a podcast", () => {
  const question = "Cine dintre ai noștri n-a apărut niciodată într-un podcast?";
  const genres = new Set(data.projectGenres.filter((g) => g.genreId === "gen_podcast_interview").map((g) => g.projectId));
  const parents = new Map(data.projects.map((p) => [p.id, p.parentId]));
  const isPodcast = (id: string | null | undefined): boolean => !!id && (genres.has(id) || isPodcast(parents.get(id)));
  // Every Role counts, also a host credited only on the series.
  const status = new Map(data.projects.map((p) => [p.id, p.status]));
  const present = new Set(data.projectTalents.filter((c) => isPodcast(c.projectId) && status.get(c.projectId) !== "proposed").map((c) => c.talentId));
  const expected = data.talents.filter((t) => !t.isExternal && !present.has(t.id)).map((t) => t.id).sort();

  const podcast = { genreIds: ["gen_podcast_interview"] };
  it.each([{ history: { ...podcast, max: 0 } }, { not: { history: podcast } }, { history: { ...podcast, types: ["episode"], max: 0 } }])(
    "leaves out every Role, the host included, for %j", async (condition) => {
      const { answer, sent } = await ask(question, { intent: "facts", includeExternal: false, condition });
      expect(sent).toHaveLength(1);
      expect(answer.warnings).toEqual([]);
      const ids = runEngine(answer.query, data, TODAY).facts!.map((f) => f.talentId);
      expect(ids.length).toBeGreaterThan(0);
      expect(ids.sort()).toEqual(expected);
    });

  it("keeps a Role, and a podcast the answer names", async () => {
    const { answer } = await ask("Cine a fost invitat în podcasturi?", { intent: "facts", condition: { history: { ...podcast, roles: ["guest"] } } });
    expect(runEngine(answer.query, data, TODAY).facts!.every((f) => f.credits.every((c) => c.role === "guest" && isPodcast(c.projectId)))).toBe(true);
    const named = { projectId: "prj_bigbro_podcast", scope: "descendants", max: 0 };
    expect((await ask("Cine n-a fost niciodată la BigBro Podcast?", { intent: "facts", condition: { history: { ...named, ...podcast } } })).answer.query.condition)
      .toEqual({ history: named });
  });

  it("asks for a clarification for a count of podcasts or another Genre", async () => {
    for (const history of [{ ...podcast, min: 3 }, { genreIds: ["gen_trap"] }]) {
      const wrong = { intent: "facts", condition: { history } };
      expect((await ask("Cine a fost la cel puțin trei podcasturi?", wrong, wrong)).answer.warnings[0].params).toEqual({ reason: "clarify" });
    }
  });
});

it("does not use a previous filter as permission to switch gender", async () => {
  const { answer } = await ask("Recommend women", { resultType: "people", genderWord: "women", condition: { field: "gender", value: "female" } });
  const changed = { mode: "refine", condition: { field: "gender", value: "male" }, platforms: ["youtube"] };
  const retry = fakeModel(changed, { mode: "refine", platforms: ["youtube"] });
  const next = await interpret("Only on YouTube", data, TODAY, retry.callModel, undefined, answer.query);
  expect(next.query.condition).toEqual({ field: "gender", value: "female" });
  expect(retry.sent).toHaveLength(2);
});

it.each([
  "Cine nu a participat niciodată la o campanie publicitară?",
  "Who has never appeared in an ad campaign?",
])("does not substitute a missing Skill for campaign history in %s", async (question) => {
  const { answer } = await ask(question, {
    intent: "facts", condition: { not: { field: "skillIds", value: "skl_campaign_credit" } },
  });
  expect(answer.query.unverified).toEqual([question]);
  expect(runEngine(answer.query, data, TODAY).facts).toBeUndefined();
});

it("still supports documented campaign experience on profiles", async () => {
  const { answer } = await ask("Ce interpreți din grup au experiență în campanii telecom?", {
    intent: "facts", talentTypes: ["singer"], includeExternal: false, skillIds: ["skl_telecom_campaign"],
  });
  expect(runEngine(answer.query, data, TODAY).facts?.map(f => f.talentId)).toEqual(["tal_antonia"]);
});
