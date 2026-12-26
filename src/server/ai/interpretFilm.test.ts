import { expect, it } from "vitest";
import controls from "../../engine/catalogue.cases.json";
import { runEngine } from "../../engine/engine";
import type { HistoryFilter } from "../../shared/condition";
import { fillQueryDefaults } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret, interpretedSchema } from "./interpret";

const data = loadDataset("data/seed");
const date = "2026-12-18";
const film: Required<Pick<HistoryFilter, "types" | "roles">> = { types: ["film"], roles: ["lead", "featured", "guest"] };
const tag = { field: "skillIds", value: "skl_film_cast" };
const ask = (text: string, fields: object) => interpretedSchema(data, text).parse(fields).query;

it.each(["Who acted in films?", "Cine a jucat în filme?"])("recovers cast history after invalid actor Roles for %s", async text => {
  const invalid = { intent: "facts", condition: { history: { types: ["film"], roles: ["actor"] } } };
  const model = fakeModel(invalid, invalid);
  const reply = await interpret(text, data, date, model.callModel);
  expect(model.sent).toHaveLength(2);
  expect(reply).toEqual({ query: fillQueryDefaults({ intent: "facts", condition: { history: film } }), warnings: [] });
  const facts = runEngine(reply.query, data, date).facts!;
  expect(facts).toHaveLength(42);
  expect(facts.every(t => t.credits.length && t.credits.every(c => film.roles.includes(c.role)))).toBe(true);
});

it.each(["Who acted in films in 2024?", "Who acted in films with Smiley?", "Who never acted in films?", "Cine a jucat în filme sau în seriale?"])(
  "never answers a narrower or compound question with the entire cast list for %s", async text => {
    const reply = await interpret(text, data, date, fakeModel({ outOfScope: true }).callModel);
    expect(reply.query.unverified).toEqual([text]);
  });

const filmControl = controls.find(c => c.number === 97)!;

it.each([filmControl.prompt, "Who in our group is on TikTok and has appeared in films?"])(
  "requires actual cast evidence for %s", (text) => {
    const query = ask(text, { intent: "facts", skillIds: [tag.value], platforms: ["tiktok"], includeExternal: false });
    expect(query.condition).toEqual({ history: film });
    expect(query.skillIds).toEqual([]);
    const sample = structuredClone(data);
    sample.talentSkills = sample.talentSkills.filter((s) => s.skillId !== tag.value);
    const rows = runEngine(query, sample, date).facts!;
    // Most film credits first, then the latest one.
    const ids = rows.map((r) => r.talentId);
    expect(ids).toEqual(["tal_bromania", "tal_selly", "tal_alex_velea", "tal_mario_fresh", "tal_cezara_cristescu", "tal_erika_isac", "tal_antonia"]);
    expect([...ids].sort()).toEqual(filmControl.expected);
    for (const row of rows) {
      expect(row.credits.length).toBeGreaterThan(0);
      expect(row.credits.every((c) => film.roles.includes(c.role))).toBe(true);
    }
    const selly = rows.find((r) => r.talentId === "tal_selly")!;
    expect(new Set(selly.credits.map((c) => c.projectId)).size).toBe(4);
  });

it("distinguishes cast, crew, proposed work and an explicit request for a Skill", () => {
  const sample = structuredClone(data);
  const id = "tal_selly";
  const films = new Set(sample.projects.filter((p) => p.type === "film").map((p) => p.id));
  for (const c of sample.projectTalents) if (films.has(c.projectId) && c.talentId === id) c.role = "director";
  sample.projects.push({
    id: "prj_prop_film_scurt", title: "Film scurt", type: "film", parentId: null, description: null,
    status: "proposed", startDate: "2027-07-01", endDate: null, brandId: null, budget: null,
    returningGuests: false, source: "test", updatedAt: "2026-12-01T00:00:00Z",
  });
  sample.projectTalents.push({ talentId: id, projectId: "prj_prop_film_scurt", role: "lead" });
  const result = (question: string) => runEngine(ask(question, { intent: "facts", condition: tag }), sample, date)
    .facts!.some((r) => r.talentId === id);
  expect(result("Who acted in films?")).toBe(false);
  expect(result("Who has the film cast experience Skill?")).toBe(true);
});

it("retains a narrower role, periods and alternatives inside exclusions", () => {
  const h = { types: ["film"], roles: ["lead"], from: "2020-01-01", min: 2 };
  const condition = { not: { or: [{ history: h }, { field: "platforms", value: "tiktok" }] } };
  expect(ask("Exclude anyone who appeared in at least two films in a lead role since 2020 or has TikTok.",
    { intent: "rank", resultType: "people", condition }).condition).toEqual(condition);
  expect(ask("Who has never appeared in films?", { intent: "facts", condition: { not: tag } }).condition)
    .toEqual({ not: { history: film } });
});

it.each(["Cine a apărut în cel puțin trei filme?", "Who appeared in at least three films?"])(
  "requires a count on film credits for %s", async (text) => {
    const model = fakeModel({ intent: "facts", skillIds: [tag.value] },
      { intent: "facts", condition: { history: { types: ["film"], min: 3 } } });
    const { query } = await interpret(text, data, date, model.callModel);
    expect(model.sent).toHaveLength(2);
    expect(query.condition).toEqual({ history: { ...film, min: 3 } });
    const rows = runEngine(query, data, date).facts!;
    expect(rows.some((r) => r.talentId === "tal_selly")).toBe(true);
    expect(rows.every((r) => new Set(r.credits.map((c) => c.projectId)).size >= 3)).toBe(true);
  });

it.each(["Recomandă-mi pe cineva cu experiență în actorie.", "Recommend someone with acting experience."])(
  "accepts a Skill or a realized cast credit without requiring both for %s", (text) => {
    const query = ask(text, { intent: "rank", skillIds: ["skl_acting"] });
    expect(query.intent).toBe("rank");
    expect(query.skillIds).toEqual([]);
    const sample = structuredClone(data);
    sample.talentSkills = sample.talentSkills.filter((s) => s.talentId !== "tal_selly");
    const qualifies = (id: string) => runEngine({ ...query, condition: { and: [query.condition!, { field: "talentId", value: id }] } }, sample, date)
      .opportunities.map((o) => o.id);
    expect(qualifies("tal_selly")).toEqual(["tal_selly"]);
    expect(qualifies("tal_connect_r")).toEqual(["tal_connect_r"]);
    expect(qualifies("tal_inna")).toEqual([]);
  });

it("keeps a film requirement narrower than general acting and preserves unrelated filters", () => {
  const q = ask("Recommend someone with film acting experience and live singing.",
    { intent: "rank", skillIds: ["skl_acting", "skl_live_singing"] });
  expect(q).toEqual(fillQueryDefaults({ resultType: "people", skillIds: ["skl_live_singing"],
    condition: { or: [{ field: "skillIds", value: "skl_film_cast" },
      { history: { types: ["film"], roles: ["lead", "featured", "guest"] } }] } }));
});

it("requires a real appearance even when the remaining predicates are valid", () => {
  const skill = { intent: "facts", skillIds: [tag.value] };
  expect(interpretedSchema(data, "Who never appeared in films?").safeParse(skill).success).toBe(false);
  const schema = interpretedSchema(data, filmControl.prompt);
  const base = { intent: "facts", includeExternal: false };
  const platform = { field: "platforms", value: "tiktok" };
  expect(schema.safeParse({ ...base, condition: platform }).success).toBe(false);
  expect(schema.safeParse({ ...base, condition: { or: [platform, tag] } }).success).toBe(false);
  expect(schema.parse({ ...base, condition: { and: [platform, { history: { types: ["film"], min: 1 } }] } }).query.condition)
    .toEqual(filmControl.query.condition);
});
