import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { interpretAnswerSchema, pitchBodySchema } from "../../shared/api";
import type { Query } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret, interpretedSchema } from "./interpret";
import { pitchFacts } from "./pitchFacts";

const data = loadDataset("data/seed");
const today = "2026-12-18";

async function ask(text: string, current?: Query) {
  const model = fakeModel();
  const reply = interpretAnswerSchema.parse(await interpret(text, data, today, model.callModel, undefined, current));
  expect(model.sent).toHaveLength(0);
  expect(reply.warnings).toEqual([]);
  return { ...runEngine(reply.query, data, today), query: reply.query };
}

it.each(["Recomandă-mi o artistă cu care Smiley nu a lansat nicio piesă.",
  "Recommend a female singer Smiley has never released a song with."])("keeps other shared work for %s", async (text) => {
  const { query, opportunities } = await ask(text);
  expect(query.collaboration).toBe("any");
  expect(query.anchorId).toBe("tal_smiley");
  expect(opportunities.map((o) => o.id)).toContain("tal_alina_eremia");
  for (const o of opportunities) {
    expect(data.talents.find((t) => t.id === o.id)).toMatchObject({ gender: "female", type: "singer" });
    expect(["tal_feli", "tal_andra"]).not.toContain(o.id);
    expect(o.pairEvidence).toEqual([{ kind: "performance", credits: [] }]);
  }
});

it.each(["Cine a produs muzică pentru Delia, fără să cânte alături de ea?",
  "Who produced music for Delia without singing with her?"])("returns directional evidence for %s", async (text) => {
  const { facts, opportunities } = await ask(text);
  expect(opportunities).toEqual([]);
  expect(facts!.map((t) => t.talentId)).toEqual(["tal_sickotoy"]);
  expect(facts![0].credits).toHaveLength(4);
  expect(facts![0].credits.every((c) => c.role === "producer" && c.collaborators[0].talentId === "tal_delia")).toBe(true);
});

it.each(["Vreau doi artiști care au cântat împreună, dar nu au făcut niciodată un podcast împreună.",
  "Find two singers who have sung together but never done a podcast together."])("links the right evidence to Pitch for %s", async (text) => {
  const { query, opportunities } = await ask(text);
  expect(query.condition).toBeNull();
  const opportunity = opportunities[0];
  const body = pitchBodySchema.parse({ query, opportunity, language: "ro", dataVersion: 1 });
  const message = pitchFacts(body, data, today);
  const title = data.projects.find((p) => p.id === opportunity.pairEvidence![0].credits[0].projectId)!.title;
  expect(message).toContain(`Shared performance credit: "${title}"`);
  expect(message).toContain("No shared podcast credit in the catalogue");
  // A pair missing from a top ten alone proves nothing. Test the fixed pair.
  const fixed = (anchorId: string, other: string) => runEngine({ ...query, anchorType: "talent", anchorId,
    resultType: "ideas", additionalTalentIds: [other] }, data, today).opportunities;
  expect(fixed("tal_smiley", "tal_connect_r")).toHaveLength(0);
  expect(fixed("tal_alex_velea", "tal_antonia")).toHaveLength(1);
});

it.each(["Vreau o colaborare muzicală nouă, dar între persoane care au mai lucrat împreună în entertainment.",
  "I want a new musical collaboration between people who have worked together in entertainment."])("combines format-specific constraints for %s", async (text) => {
  const { query, opportunities } = await ask(text);
  expect(query.projectType).toBe("song");
  expect(opportunities.length).toBeGreaterThan(0);
  for (const o of opportunities) {
    expect(o.pairEvidence).toMatchObject([{ kind: "performance", credits: [] }, { kind: "entertainment", credits: [{ participants: [{}, {}] }] }]);
  }
});

it("refines trios without losing existing requirements or leaking them to a new question", async () => {
  const trio = await ask("Vreau trei artiști care au cântat împreună");
  const filtered = await ask("Fără podcast împreună", trio.query);
  expect(filtered.query.groupSize).toBe(3);
  expect(filtered.query.pairHistory).toHaveLength(2);
  const model = fakeModel({ mode: "new", projectFacts: { talentId: "tal_delia", kind: "songs" } });
  const next = await interpret("Pe ce piese apare Delia?", data, today, model.callModel, undefined, filtered.query);
  expect(next.query.pairHistory).toBeUndefined();
  expect(next.query.projectFacts).toEqual({ talentId: "tal_delia", kind: "songs" });
});

it("pauses ambiguous criteria and rejects invented gender filters", async () => {
  for (const text of ["Vreau doi artiști care au cântat împreună dar doar în câțiva ani din 2025 încoace",
    "Recomandă-mi o artistă cu care Necunoscut nu a lansat nicio piesă"]) {
    const reply = await interpret(text, data, today, fakeModel().callModel);
    expect(reply.query.unverified).toEqual([text]);
  }
  expect(interpretedSchema(data, "Recommend someone").safeParse({
    resultType: "people", condition: { field: "gender", value: "male" },
  }).success).toBe(false);
});

it("keeps the anchor and performance exclusion when narrowing by gender", async () => {
  const start = await ask("Vreau o colaborare muzicală nouă cu Smiley");
  const narrowed = await ask("Doar artiste", start.query);
  expect(narrowed.query).toEqual({ ...start.query, condition: { field: "gender", value: "female" } });
  expect(narrowed.opportunities).toEqual((await ask("Recommend a female singer who has never sung with Smiley")).opportunities);
  const male = await ask("Only male singers", narrowed.query);
  expect(male.query.condition).toEqual({ field: "gender", value: "male" });
});

it("applies explicit casting criteria to listings and group members", async () => {
  const women = await ask("Arată-mi toate artistele");
  expect(women.facts!.map((t) => t.talentId).sort()).toEqual(
    data.talents.filter((t) => t.type === "singer" && t.gender === "female").map((t) => t.id).sort());
  const duo = await ask("Vreau două artiste");
  expect(duo.opportunities).toHaveLength(10);
  expect(duo.query.condition).toEqual({ field: "gender", value: "female" });
  expect((await ask("Recomandă-mi o artistă pentru Smiley")).query.anchorId).toBe("tal_smiley");
});

it("a negative history question excludes the named performer and actual duets", async () => {
  const r = await ask("Cine nu a cântat niciodată cu Smiley?");
  const ids = r.facts!.map((f) => f.talentId);
  expect(ids).toContain("tal_alina_eremia");
  for (const id of ["tal_smiley", "tal_andra", "tal_feli", "tal_connect_r"]) expect(ids).not.toContain(id);
});

it("retains gender and pair history when the model adds an unrelated condition", async () => {
  const { query } = await ask("Recommend a female singer who has never sung with Smiley");
  const extra = { field: "skillIds", value: data.skills[0].id };
  const changed = interpretedSchema(data, "also require this skill", query).parse({ mode: "refine", condition: extra }).query;
  expect(changed.condition).toEqual({ and: [query.condition, extra] });
  expect(changed.pairHistory).toEqual(query.pairHistory);
});

it.each([
  "Cu ce artistă ar putea Smiley să scoată prima lor piesă împreună?",
  "Cu care cântăreață poate Smiley să lanseze prima piesă împreună?",
  "Which female singer could record her first song with Smiley?",
  "Which female artist could Smiley release their first track with?",
])("preserves gender and only excludes shared performance for %s", async (text) => {
  const reference = await ask("Recomandă-mi o artistă cu care Smiley nu a lansat nicio piesă.");
  expect(await ask(text)).toEqual(reference);
});

it.each([
  "Caut doi artiști care au cântat împreună dar n-au fost niciodată la același podcast.",
  "Vreau un duo care a cântat împreună dar nu a fost împreună la podcast.",
  "Suggest a duo that has sung together but never appeared on the same podcast.",
  "Find a trio who have sung together but have never been together on a podcast.",
])("keeps both role filters when paraphrased as %s", async (text) => {
  const { query, opportunities } = await ask(text);
  expect(query).toMatchObject({ resultType: "groups", groupSize: text.includes("trio") ? 3 : 2,
    pairHistory: [{ kind: "performance", mode: "worked_before" }, { kind: "podcast", mode: "never_worked" }] });
  expect(opportunities.length).toBeGreaterThan(0);
});

it("pauses when a first song has an unresolved participant or a qualifier that would be lost", async () => {
  for (const text of ["Cu ce artistă ar putea Unknown să scoată prima lor piesă împreună?",
    "Cu ce artistă ar putea Smiley să scoată prima lor piesă împreună în 2028?",
    "Vreau un duo care a cântat împreună dar nu a fost împreună la podcast în unele luni din 2025"]) {
    const reply = await interpret(text, data, today, fakeModel().callModel);
    expect(reply.query.unverified).toEqual([text]);
  }
});
