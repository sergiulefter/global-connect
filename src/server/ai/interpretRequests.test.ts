import { join } from "node:path";
import { describe, expect, it } from "vitest";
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
